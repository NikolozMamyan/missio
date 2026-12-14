<?php

namespace App\Controller;

use App\Entity\Activity;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\Task;
use App\Entity\User;
use App\Service\TeamFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Removing a contact never deletes their account: they leave the projects of my workspace and those
 * projects' tasks stop being assigned to them. Someone still in my (shared) team gets a workspace of
 * their own. A pending invitation of mine is cancelled; an invitee left with nothing is deleted.
 */
#[Route('/api/team/members/{id}', requirements: ['id' => '\d+'], format: 'json')]
#[IsGranted('ROLE_ADMIN')]
final class TeamMemberController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly TeamFactory $factory,
    ) {
    }

    #[Route('', name: 'api_team_member_remove', methods: ['DELETE'])]
    public function remove(int $id): Response
    {
        /** @var User $me */
        $me = $this->getUser();
        $mine = $me->getTeam();
        $user = $this->em->getRepository(User::class)->find($id);
        if ($user === $me) {
            return new JsonResponse(['detail' => 'Tu ne peux pas te retirer toi-même.'], 403);
        }
        $invitations = $user ? $this->em->getRepository(Invitation::class)->findBy(['user' => $user, 'invitedBy' => $me]) : [];
        $projects = $user ? $this->em->createQuery('SELECT p FROM ' . Project::class . ' p WHERE p.team = :team AND :u MEMBER OF p.members')
            ->setParameter('team', $mine)->setParameter('u', $user)->getResult() : [];
        $sameTeam = $user && $user->getTeam() === $mine;
        if (!$user || (!$sameTeam && !$projects && !$invitations)) {
            return new JsonResponse(['detail' => 'Contact introuvable.'], 404);
        }

        foreach ($projects as $project) {
            $project->removeMember($user);
            $this->em->persist(new Activity($project, $me, 'member.removed', 'a retiré ' . $user->getFullName() . ' (@' . $user->getHandle() . ') du projet'));
        }
        // The tasks of my workspace's projects are no longer theirs.
        $this->em->createQuery('UPDATE ' . Task::class . ' t SET t.assignee = NULL WHERE t.assignee = :u AND t.team = :team AND t.project IS NOT NULL')
            ->setParameter('u', $user)->setParameter('team', $mine)->execute();

        // My invitation is what linked us: without it (and without shared projects) we no longer see each other.
        foreach ($invitations as $invitation) {
            $this->em->remove($invitation);
        }
        $this->em->flush();

        if ($user->isPending()) {
            // An invitee with no project left and no other invitation is gone (their empty workspace with them).
            $left = (int) $this->em->createQuery('SELECT COUNT(p.id) FROM ' . Project::class . ' p WHERE :u MEMBER OF p.members')
                ->setParameter('u', $user)->getSingleScalarResult()
                + $this->em->getRepository(Invitation::class)->count(['user' => $user]);
            if ($left === 0) {
                $sameTeam ? $this->em->remove($user) : $this->em->remove($user->getTeam()); // cascades to the user
                $this->em->flush();

                return new Response(null, 204);
            }
        }

        if ($sameTeam) {
            $this->factory->moveToOwnSpace($user);
        }

        return new Response(null, 204);
    }
}
