<?php

namespace App\Controller;

use App\Entity\Activity;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\User;
use App\Service\MeView;
use App\Service\TeamFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Validator\ValidatorInterface;

#[Route('/api/auth', format: 'json')]
final class AuthController extends AbstractController
{
    use JsonInputTrait;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly ValidatorInterface $validator,
        private readonly Security $security,
    ) {
    }

    /** The json_login authenticator handles the credentials; this only runs once logged in. */
    #[Route('/login', name: 'api_auth_login', methods: ['POST'])]
    public function login(): JsonResponse
    {
        $user = $this->getUser();
        if (!$user instanceof User) {
            return new JsonResponse(['detail' => 'Identifiants manquants.'], 400);
        }
        return new JsonResponse(MeView::of($user));
    }

    /** Intercepted by the firewall's logout (see LogoutListener). */
    #[Route('/logout', name: 'api_auth_logout', methods: ['POST'])]
    public function logout(): never
    {
        throw new \LogicException('Handled by the security firewall.');
    }

    #[Route('/me', name: 'api_auth_me', methods: ['GET'])]
    public function me(): JsonResponse
    {
        $user = $this->getUser();
        return $user instanceof User
            ? new JsonResponse(MeView::of($user))
            : new JsonResponse(['detail' => 'Non connecté.'], 401);
    }

    /** Own preferences (only the e-mail notifications switch for now). */
    #[Route('/me', name: 'api_auth_me_update', methods: ['PATCH'])]
    public function updateMe(Request $request): JsonResponse
    {
        $user = $this->getUser();
        if (!$user instanceof User) {
            return new JsonResponse(['detail' => 'Non connecté.'], 401);
        }
        $in = $this->input($request);
        if (array_key_exists('emailNotifications', $in)) {
            $user->setEmailNotifications((bool) $in['emailNotifications']);
        }
        $this->em->flush();

        return new JsonResponse(MeView::of($user));
    }

    #[Route('/register', name: 'api_auth_register', methods: ['POST'])]
    public function register(Request $request, TeamFactory $factory): JsonResponse
    {
        $in = $this->input($request);
        $in = [
            'teamName' => trim((string) ($in['teamName'] ?? '')),
            'fullName' => trim((string) ($in['fullName'] ?? '')),
            'email' => mb_strtolower(trim((string) ($in['email'] ?? ''))),
            'password' => (string) ($in['password'] ?? ''),
        ];
        $violations = $this->validator->validate($in, new Assert\Collection([
            'teamName' => [new Assert\NotBlank(message: 'Donne un nom à ton équipe.'), new Assert\Length(max: 120)],
            'fullName' => [new Assert\NotBlank(message: 'Indique ton nom.'), new Assert\Length(max: 120)],
            'email' => [new Assert\NotBlank(message: 'Indique ton e-mail.'), new Assert\Email(message: 'Adresse e-mail invalide.')],
            'password' => self::passwordRules(),
        ]));
        if (count($violations)) {
            return $this->violations($violations);
        }
        if ($this->em->getRepository(User::class)->findOneBy(['email' => $in['email']])) {
            return $this->violations(['email' => 'Cette adresse e-mail a déjà un compte.']);
        }

        $user = $factory->create($in['teamName'], $in['fullName'], $in['email'], TeamFactory::handleFrom($in['fullName']), $in['password']);
        $this->em->flush();
        $this->security->login($user, 'json_login', 'main');

        return new JsonResponse(MeView::of($user), 201);
    }

    #[Route('/invitation/{token}', name: 'api_auth_invitation_show', methods: ['GET'])]
    public function showInvitation(string $token): JsonResponse
    {
        $invitation = $this->usableInvitation($token);
        if (!$invitation) {
            return new JsonResponse(['detail' => 'Cette invitation n’existe pas ou a expiré.'], 404);
        }
        $user = $invitation->getUser();

        return new JsonResponse([
            'email' => $user->getEmail(),
            'fullName' => $user->getFullName(),
            'handle' => $user->getHandle(),
            // What they are invited to: the projects shared with them (they have a workspace of their own).
            'teamName' => implode(', ', array_map(fn (Project $p) => $p->getName(), $this->em->createQuery('SELECT p FROM ' . Project::class . ' p WHERE :u MEMBER OF p.members ORDER BY p.name')
                ->setParameter('u', $user)->getResult())) ?: 'Missio',
            'invitedBy' => $invitation->getInvitedBy()?->getFullName(),
        ]);
    }

    #[Route('/invitation/{token}', name: 'api_auth_invitation_accept', methods: ['POST'])]
    public function acceptInvitation(string $token, Request $request, UserPasswordHasherInterface $hasher): JsonResponse
    {
        $invitation = $this->usableInvitation($token);
        if (!$invitation) {
            return new JsonResponse(['detail' => 'Cette invitation n’existe pas ou a expiré.'], 404);
        }
        $in = $this->input($request);
        $user = $invitation->getUser();

        $violations = $this->validator->validate((string) ($in['password'] ?? ''), self::passwordRules());
        if (count($violations)) {
            return $this->violations($violations, 'password');
        }
        if (isset($in['fullName']) && trim((string) $in['fullName']) !== '') {
            $user->setFullName((string) $in['fullName']);
        }
        if (isset($in['handle']) && trim((string) $in['handle']) !== '') {
            $user->setHandle(trim((string) $in['handle']));
        }
        $violations = $this->validator->validate($user);
        if (count($violations)) {
            return $this->violations($violations);
        }

        $user->setPassword($hasher->hashPassword($user, (string) $in['password']));
        $invitation->accept();

        $projects = $this->em->createQuery('SELECT p FROM ' . Project::class . ' p WHERE :u MEMBER OF p.members')
            ->setParameter('u', $user)->getResult();
        foreach ($projects as $project) {
            $this->em->persist(new Activity($project, $user, 'member.joined', 'a rejoint le projet'));
        }
        $this->em->flush();
        $this->security->login($user, 'json_login', 'main');

        return new JsonResponse(MeView::of($user));
    }

    private static function passwordRules(): array
    {
        return [new Assert\NotBlank(message: 'Choisis un mot de passe.'), new Assert\Length(min: 8, minMessage: 'Au moins 8 caractères.')];
    }

    private function usableInvitation(string $token): ?Invitation
    {
        $invitation = $this->em->getRepository(Invitation::class)->findOneBy(['token' => $token]);

        return $invitation?->isUsable() ? $invitation : null;
    }
}
