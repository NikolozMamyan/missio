<?php

namespace App\Controller;

use ApiPlatform\Metadata\IriConverterInterface;
use App\Entity\Activity;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\User;
use App\Enum\MemberRole;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Bridge\Twig\Mime\TemplatedEmail;
use Symfony\Component\Mime\Address;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;
use Symfony\Component\Validator\Validator\ValidatorInterface;

/**
 * Invites colleagues by e-mail. Each invitee immediately becomes a pending member
 * (assignable with @pseudo) and receives a link to choose a password.
 */
#[Route('/api/team', format: 'json')]
#[IsGranted('ROLE_MEMBER')]
final class InvitationController extends AbstractController
{
    use JsonInputTrait;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly MailerInterface $mailer,
        private readonly LoggerInterface $logger,
        #[Autowire('%env(FRONT_URL)%')] private readonly string $frontUrl,
        #[Autowire('%env(MAILER_FROM)%')] private readonly string $mailFrom,
        #[Autowire('%env(MAILER_DSN)%')] private readonly string $mailerDsn,
    ) {
    }

    #[Route('/invitations', name: 'api_team_invite', methods: ['POST'])]
    public function invite(Request $request, ValidatorInterface $validator, IriConverterInterface $iris): JsonResponse
    {
        /** @var User $me */
        $me = $this->getUser();
        $in = $this->input($request);

        $role = MemberRole::tryFrom((string) ($in['role'] ?? 'member')) ?? MemberRole::Member;
        if ($role === MemberRole::Admin && !$this->isGranted('ROLE_ADMIN')) {
            return $this->violations(['role' => 'Seul un admin peut inviter un autre admin.']);
        }

        $projects = [];
        foreach ((array) ($in['projects'] ?? []) as $iri) {
            try {
                $project = $iris->getResourceFromIri((string) $iri); // team-scoped by TeamScopeExtension
            } catch (\Throwable) {
                return $this->violations(['projects' => 'Projet introuvable.']);
            }
            if ($project instanceof Project) {
                $projects[] = $project;
            }
        }

        $invitees = array_values((array) ($in['invitees'] ?? []));
        if (!$invitees) {
            return $this->violations(['invitees' => 'Ajoute au moins une adresse e-mail.']);
        }

        $memberCount = $this->em->getRepository(User::class)->count(['team' => $me->getTeam()]);
        $created = [];
        $handles = [];
        foreach ($invitees as $i => $row) {
            $user = (new User())
                ->setTeam($me->getTeam())
                ->setEmail((string) ($row['email'] ?? ''))
                ->setHandle(trim((string) ($row['handle'] ?? '')))
                ->setFullName((string) ($row['fullName'] ?? ''))
                ->setRole($role)
                ->setAvatar($memberCount + $i + 1);

            $violations = $validator->validate($user);
            if (count($violations)) {
                return $this->violations($violations, "invitees[$i].");
            }
            if (isset($handles[$user->getHandle()])) {
                return $this->violations(["invitees[$i].handle" => '@' . $user->getHandle() . ' est en double dans la liste.']);
            }
            $handles[$user->getHandle()] = true;
            $created[] = $user;
        }

        $result = [];
        foreach ($created as $user) {
            $this->em->persist($user);
            $invitation = new Invitation($user, $me);
            $this->em->persist($invitation);
            foreach ($projects as $project) {
                $project->addMember($user);
                $this->em->persist(new Activity($project, $me, 'member.invited', 'a invité ' . $user->getFullName() . ' (@' . $user->getHandle() . ')'));
            }
            $result[] = ['user' => $user, 'invitation' => $invitation];
        }
        $this->em->flush();

        return new JsonResponse(['invited' => array_map(fn (array $r) => $this->send($r['user'], $r['invitation'], $me), $result)], 201);
    }

    /** New link for a pending member (the previous one stops working). */
    #[Route('/members/{id}/invitation', name: 'api_team_reinvite', methods: ['POST'])]
    public function reinvite(int $id): JsonResponse
    {
        /** @var User $me */
        $me = $this->getUser();
        $user = $this->em->getRepository(User::class)->findOneBy(['id' => $id, 'team' => $me->getTeam()]);
        if (!$user || !$user->isPending()) {
            return new JsonResponse(['detail' => 'Aucune invitation en attente pour ce membre.'], 404);
        }
        foreach ($this->em->getRepository(Invitation::class)->findBy(['user' => $user]) as $old) {
            $this->em->remove($old);
        }
        $this->em->flush();
        $invitation = new Invitation($user, $me);
        $this->em->persist($invitation);
        $this->em->flush();

        return new JsonResponse($this->send($user, $invitation, $me));
    }

    private function send(User $user, Invitation $invitation, User $me): array
    {
        $url = rtrim($this->frontUrl, '/') . '/invitation/' . $invitation->getToken();
        $team = $user->getTeam()?->getName();

        // With the null transport nothing leaves the server: say so, the inviter shares the link by hand.
        $sent = false;
        if (!str_starts_with($this->mailerDsn, 'null://')) {
            try {
                $this->mailer->send((new TemplatedEmail())
                    ->from(Address::create($this->mailFrom))
                    ->replyTo(new Address($me->getEmail(), $me->getFullName()))
                    ->to(new Address($user->getEmail(), $user->getFullName()))
                    ->subject($me->getFullName() . ' t’invite sur Missio')
                    ->htmlTemplate('emails/invitation.html.twig')
                    ->textTemplate('emails/invitation.txt.twig')
                    ->context(['name' => $user->getFullName(), 'inviter' => $me->getFullName(), 'team' => $team, 'handle' => $user->getHandle(), 'url' => $url]));
                $sent = true;
            } catch (\Throwable $e) {
                $this->logger->warning('Invitation e-mail not sent: ' . $e->getMessage());
            }
        }

        return ['user' => '/api/users/' . $user->getId(), 'email' => $user->getEmail(), 'handle' => $user->getHandle(), 'inviteUrl' => $url, 'emailSent' => $sent];
    }
}
