<?php

namespace App\Controller;

use ApiPlatform\Metadata\IriConverterInterface;
use App\Entity\Activity;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\User;
use App\Enum\MemberRole;
use App\Service\Notifier;
use App\Service\TeamFactory;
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
 * Invites people by e-mail. A new address gets a pending account with a workspace of its own
 * (nobody is put into the inviter's team), joins the chosen projects and receives a link to choose
 * a password. An address that already has an account simply joins the chosen projects.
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
        private readonly Notifier $notifier,
        private readonly TeamFactory $factory,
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
        $existing = [];
        $handles = [];
        foreach ($invitees as $i => $row) {
            $email = mb_strtolower(trim((string) ($row['email'] ?? '')));
            // Someone who already has an account (any team) joins the chosen projects, keeping their account.
            $known = $email !== '' ? $this->em->getRepository(User::class)->findOneBy(['email' => $email]) : null;
            if ($known) {
                if (!$projects) {
                    return $this->violations(["invitees[$i].email" => $email . ' a déjà un compte Missio : choisis au moins un projet où l’inviter.']);
                }
                $existing[] = $known;
                continue;
            }

            // Admin of their own workspace (a guest stays a guest: projects they are invited to only).
            $user = (new User())
                ->setEmail($email)
                ->setHandle(trim((string) ($row['handle'] ?? '')))
                ->setFullName((string) ($row['fullName'] ?? ''))
                ->setRole($role === MemberRole::Guest ? MemberRole::Guest : MemberRole::Admin)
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
            $user->setTeam($this->factory->space($user->getFullName()));
            $this->em->persist($user);
            $invitation = new Invitation($user, $me);
            $this->em->persist($invitation);
            foreach ($projects as $project) {
                $project->addMember($user);
                $this->em->persist(new Activity($project, $me, 'member.invited', 'a invité ' . $user->getFullName() . ' (@' . $user->getHandle() . ')'));
            }
            $result[] = ['user' => $user, 'invitation' => $invitation];
        }
        $added = [];
        foreach ($existing as $user) {
            $joined = false;
            foreach ($projects as $project) {
                if (!$project->getMembers()->contains($user)) {
                    $project->addMember($user);
                    $this->em->persist(new Activity($project, $me, 'member.added', 'a ajouté ' . $user->getFullName() . ' (@' . $user->getHandle() . ') au projet'));
                    $this->notifier->addedToProject($project, $user, $me);
                    $joined = true;
                }
            }
            $added[] = [
                'user' => '/api/users/' . $user->getId(), 'email' => $user->getEmail(), 'handle' => $user->getHandle(),
                'inviteUrl' => null, 'emailSent' => $joined && $user->wantsEmails() && !str_starts_with($this->mailerDsn, 'null://'), 'existing' => true,
            ];
        }
        $this->em->flush();

        return new JsonResponse(['invited' => [...array_map(fn (array $r) => $this->send($r['user'], $r['invitation'], $me), $result), ...$added]], 201);
    }

    /** New link for a pending member (the previous one stops working). */
    #[Route('/members/{id}/invitation', name: 'api_team_reinvite', methods: ['POST'])]
    public function reinvite(int $id): JsonResponse
    {
        /** @var User $me */
        $me = $this->getUser();
        $user = $this->em->getRepository(User::class)->find($id);
        $mine = $user && ($user->getTeam() === $me->getTeam() || $this->em->getRepository(Invitation::class)->count(['user' => $user, 'invitedBy' => $me]) > 0);
        if (!$mine || !$user->isPending()) {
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
        $team = implode(', ', array_map(fn (Project $p) => $p->getName(), $this->em->createQuery('SELECT p FROM ' . Project::class . ' p WHERE :u MEMBER OF p.members ORDER BY p.name')
            ->setParameter('u', $user)->getResult()));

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
