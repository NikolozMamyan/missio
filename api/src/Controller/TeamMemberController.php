<?php

namespace App\Controller;

use App\Entity\Activity;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\Task;
use App\Entity\Team;
use App\Entity\User;
use App\Enum\MemberRole;
use App\Service\Stages;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Removing someone from the team never deletes their account: they leave the team's projects,
 * its tasks stop being assigned to them, and they get a personal workspace of their own
 * (where they keep their personal tasks). A pending invitation is simply cancelled.
 */
#[Route('/api/team/members/{id}', requirements: ['id' => '\d+'], format: 'json')]
#[IsGranted('ROLE_ADMIN')]
final class TeamMemberController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Stages $stages,
    ) {
    }

    #[Route('', name: 'api_team_member_remove', methods: ['DELETE'])]
    public function remove(int $id): Response
    {
        /** @var User $me */
        $me = $this->getUser();
        $old = $me->getTeam();
        $user = $this->em->getRepository(User::class)->findOneBy(['id' => $id, 'team' => $old]);
        if (!$user) {
            return new JsonResponse(['detail' => 'Membre introuvable.'], 404);
        }
        if ($user === $me) {
            return new JsonResponse(['detail' => 'Tu ne peux pas te retirer toi-même de l’équipe.'], 403);
        }

        $projects = $this->em->createQuery('SELECT p FROM ' . Project::class . ' p WHERE p.team = :team AND :u MEMBER OF p.members')
            ->setParameter('team', $old)->setParameter('u', $user)->getResult();
        foreach ($projects as $project) {
            $project->removeMember($user);
            $this->em->persist(new Activity($project, $me, 'member.removed', 'a retiré ' . $user->getFullName() . ' (@' . $user->getHandle() . ') de l’équipe'));
        }
        // The team's tasks are no longer theirs (personal ones without a project move with them below).
        $this->em->createQuery('UPDATE ' . Task::class . ' t SET t.assignee = NULL WHERE t.assignee = :u AND t.team = :team AND (t.project IS NOT NULL OR t.createdBy <> :u OR t.createdBy IS NULL)')
            ->setParameter('u', $user)->setParameter('team', $old)->execute();

        if ($user->isPending()) {
            // No account yet: cancel the invitation.
            foreach ($this->em->getRepository(Invitation::class)->findBy(['user' => $user]) as $invitation) {
                $this->em->remove($invitation);
            }
            $this->em->remove($user);
            $this->em->flush();

            return new Response(null, 204);
        }

        $team = (new Team())->setName('Espace de ' . $user->getFullName());
        $this->em->persist($team);
        $this->stages->createDefaults($team, null);
        $this->em->flush();

        // Their own tasks without a project follow them, on the matching stage of the new workspace.
        $personal = $this->em->createQuery('SELECT t FROM ' . Task::class . ' t WHERE t.team = :team AND t.project IS NULL AND t.createdBy = :u')
            ->setParameter('team', $old)->setParameter('u', $user)->getResult();
        foreach ($personal as $task) {
            $task->setTeam($team);
            $task->setStage($this->stages->resolve($task->getStage(), $team, null));
        }

        $user->setTeam($team)->setRole(MemberRole::Admin);
        $this->em->flush();

        return new Response(null, 204);
    }
}
