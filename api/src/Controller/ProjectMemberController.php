<?php

namespace App\Controller;

use App\Entity\Activity;
use App\Entity\Project;
use App\Entity\User;
use App\Service\Access;
use App\Service\Notifier;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Who is in a project (projects are only visible to their members, admins included).
 * Adding: any member of the project or an admin (not guests).
 * Removing: an admin of the project's team or the project's creator; anyone may leave, except the creator.
 * Members may come from other teams (invited into the project by e-mail).
 */
#[Route('/api/projects/{id}/members/{userId}', requirements: ['id' => '\d+', 'userId' => '\d+'], format: 'json')]
#[IsGranted('ROLE_USER')]
final class ProjectMemberController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Notifier $notifier,
    ) {
    }

    #[Route('', name: 'api_project_member_add', methods: ['PUT'])]
    public function add(int $id, int $userId): Response
    {
        [$me, $project, $user] = $this->load($id, $userId);
        if (!$project || !$user) {
            return new JsonResponse(['detail' => 'Projet ou membre introuvable.'], 404);
        }
        if ($me->isGuest()) {
            return new JsonResponse(['detail' => 'Un invité ne peut pas ajouter de membres.'], 403);
        }
        if (!$project->getMembers()->contains($user)) {
            $project->addMember($user);
            $this->em->persist(new Activity($project, $me, 'member.added', 'a ajouté ' . $user->getFullName() . ' (@' . $user->getHandle() . ') au projet'));
            $this->em->flush();
            $this->notifier->addedToProject($project, $user, $me);
        }

        return new Response(null, 204);
    }

    #[Route('', name: 'api_project_member_remove', methods: ['DELETE'])]
    public function remove(int $id, int $userId): Response
    {
        [$me, $project, $user] = $this->load($id, $userId);
        if (!$project || !$user) {
            return new JsonResponse(['detail' => 'Projet ou membre introuvable.'], 404);
        }
        if ($user === $project->getCreatedBy()) {
            return new JsonResponse(['detail' => 'Le créateur du projet en reste membre.'], 403);
        }
        $allowed = $user === $me
            || ($this->isGranted('ROLE_ADMIN') && $project->getTeam() === $me->getTeam())
            || (!$me->isGuest() && $project->getCreatedBy() === $me);
        if (!$allowed) {
            return new JsonResponse(['detail' => 'Seuls un admin et le créateur du projet peuvent retirer quelqu’un.'], 403);
        }
        if ($project->getMembers()->contains($user)) {
            $project->removeMember($user);
            $this->em->persist(new Activity($project, $me, 'member.removed', $user === $me
                ? 'a quitté le projet'
                : 'a retiré ' . $user->getFullName() . ' (@' . $user->getHandle() . ') du projet'));
            $this->em->flush();
        }

        return new Response(null, 204);
    }

    /** @return array{0: User, 1: ?Project, 2: ?User} */
    private function load(int $id, int $userId): array
    {
        /** @var User $me */
        $me = $this->getUser();
        $project = $this->em->getRepository(Project::class)->find($id);
        if ($project && !Access::seesProject($me, $project)) {
            $project = null;
        }
        // Anyone the user knows: their team, or someone they already share a project with.
        $user = $this->em->getRepository(User::class)->find($userId);
        if ($user && $user->getTeam() !== $me->getTeam()) {
            $shared = (int) $this->em->createQuery('SELECT COUNT(p.id) FROM ' . Project::class . ' p WHERE :me MEMBER OF p.members AND :u MEMBER OF p.members')
                ->setParameter('me', $me)->setParameter('u', $user)->getSingleScalarResult();
            if (!$shared) {
                $user = null;
            }
        }

        return [$me, $project, $user];
    }
}
