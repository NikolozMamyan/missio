<?php

namespace App\State;

use ApiPlatform\Metadata\Operation;
use ApiPlatform\Metadata\Post;
use ApiPlatform\State\ProcessorInterface;
use App\Entity\Activity;
use App\Entity\Comment;
use App\Entity\Project;
use App\Entity\Section;
use App\Entity\Stage;
use App\Entity\Task;
use App\Entity\TeamOwnedInterface;
use App\Entity\User;
use App\Service\Access;
use App\Service\Notifier;
use App\Service\Stages;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\DependencyInjection\Attribute\AsDecorator;
use Symfony\Component\DependencyInjection\Attribute\AutowireDecorated;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

/**
 * Runs before every API write: attaches new rows to the user's team and author,
 * fills sensible defaults and records the project activity feed.
 */
#[AsDecorator('api_platform.doctrine.orm.state.persist_processor')]
final class AppPersistProcessor implements ProcessorInterface
{
    public function __construct(
        #[AutowireDecorated] private readonly ProcessorInterface $inner,
        private readonly Security $security,
        private readonly EntityManagerInterface $em,
        private readonly Stages $stages,
        private readonly Notifier $notifier,
    ) {
    }

    public function process(mixed $data, Operation $operation, array $uriVariables = [], array $context = []): mixed
    {
        $user = $this->security->getUser();
        if ($user instanceof User) {
            $isNew = $operation instanceof Post;

            if ($data instanceof TeamOwnedInterface && $data->getTeam() === null) {
                $data->setTeam($user->getTeam());
            }

            match (true) {
                $data instanceof Task => $this->task($data, $user, $isNew, $context['previous_data'] ?? null),
                $data instanceof Project => $isNew ? $this->newProject($data, $user) : null,
                $data instanceof Comment => $isNew ? $this->newComment($data, $user) : null,
                $data instanceof Stage => $isNew ? $this->newStage($data) : null,
                $data instanceof Section => $isNew && $data->getPosition() === 0 ? $this->newSection($data) : null,
                default => null,
            };
        }

        return $this->inner->process($data, $operation, $uriVariables, $context);
    }

    private function task(Task $task, User $user, bool $isNew, mixed $previous): void
    {
        // A section always belongs to the task's project.
        $section = $task->getSection();
        if ($section !== null) {
            if ($task->getProject() === null) {
                $task->setProject($section->getProject());
            } elseif ($section->getProject() !== $task->getProject()) {
                $task->setSection(null);
            }
        }

        $project = $task->getProject();
        // A task lives in its project's team (members may come from other teams); without a project, in the user's.
        if ($project) {
            $task->setTeam($project->getTeam());
        } elseif ($previous instanceof Task && $previous->getProject() !== null) {
            $task->setTeam($user->getTeam());
        }
        // The stage always comes from the task's project (same label when the project changes).
        $stage = $this->stages->resolve($task->getStage(), $task->getTeam(), $project);
        if ($stage !== $task->getStage()) {
            $task->setStage($stage);
        }

        // Whoever gets a task of a project joins it, so they can see the task.
        $assignee = $task->getAssignee();
        // Without a project a task stays in its workspace: it is shared through projects only.
        if (!$project && $assignee && $assignee->getTeam() !== $task->getTeam()
            && ($isNew || !$previous instanceof Task || $previous->getAssignee()?->getId() !== $assignee->getId())) {
            throw new UnprocessableEntityHttpException('Une tâche sans projet reste dans ton espace : mets-la dans un projet partagé avec @' . $assignee->getHandle() . ' pour la lui confier.');
        }
        if ($project && $assignee && !Access::seesProject($assignee, $project)) {
            $project->addMember($assignee);
            $this->log($project, $user, 'member.added', 'a ajouté ' . $assignee->getFullName() . ' (@' . $assignee->getHandle() . ') au projet');
            $this->notifier->addedToProject($project, $assignee, $user);
        }

        if ($isNew) {
            $task->setCreatedBy($user);
            if ($project) {
                $assignee = $task->getAssignee();
                $for = $assignee && $assignee !== $user ? ' pour @' . $assignee->getHandle() : '';
                $this->log($project, $user, 'task.created', 'a ajouté « ' . $task->getTitle() . ' »' . $for);
            }
            $this->notifier->assigned($task, $user);
            return;
        }

        if ($previous instanceof Task && $task->getAssignee() !== null && $previous->getAssignee()?->getId() !== $task->getAssignee()->getId()) {
            $this->notifier->assigned($task, $user);
        }

        if (!$previous instanceof Task || $previous->getStage()?->getId() === $task->getStage()?->getId()) {
            return;
        }
        // Same stage label after a project change is not a move.
        if ($previous->getProject()?->getId() !== $project?->getId() && $previous->isDone() === $task->isDone()
            && mb_strtolower((string) $previous->getStage()?->getLabel()) === mb_strtolower((string) $task->getStage()?->getLabel())) {
            return;
        }
        if ($project) {
            $task->isDone()
                ? $this->log($project, $user, 'task.completed', 'a terminé « ' . $task->getTitle() . ' »')
                : $this->log($project, $user, 'task.moved', 'a passé « ' . $task->getTitle() . ' » à « ' . $task->getStage()?->getLabel() . ' »');
        }
        $this->notifier->moved($task, $user);
    }

    private function newProject(Project $project, User $user): void
    {
        $project->setCreatedBy($user);
        $project->addMember($user);
        $this->stages->createDefaults($user->getTeam(), $project);
        $this->log($project, $user, 'project.created', 'a créé le projet');
    }

    private function newComment(Comment $comment, User $user): void
    {
        $comment->setAuthor($user);
        $task = $comment->getTask();
        if ($task?->getProject()) {
            $this->log($task->getProject(), $user, 'comment.created', 'a commenté « ' . $task->getTitle() . ' »', $comment->getBody());
        }
        if ($task && (Notifier::mentions($comment->getBody()) || $task->getAssignee())) {
            // Who can be mentioned: the project's members, or the team for a task without a project.
            $people = $task->getProject() ? $task->getProject()->getMembers()->toArray() : $this->em->getRepository(User::class)->findBy(['team' => $user->getTeam()]);
            $this->notifier->commented($comment, $user, $people);
        }
    }

    /** New stages go right before the "done" stage of their set, which always stays last. */
    private function newStage(Stage $stage): void
    {
        if ($stage->getProject()) {
            $stage->setTeam($stage->getProject()->getTeam());
        }
        $stages = $this->em->getRepository(Stage::class)->findBy(['team' => $stage->getTeam(), 'project' => $stage->getProject()], ['position' => 'ASC']);
        $position = 0;
        $done = null;
        foreach ($stages as $s) {
            if ($s->isDone()) {
                $done = $s;
            } else {
                $position = max($position, $s->getPosition() + 1);
            }
        }
        $stage->setPosition($position);
        $done?->setPosition($position + 1);
    }

    private function newSection(Section $section): void
    {
        $max = $this->em->createQuery('SELECT MAX(s.position) FROM ' . Section::class . ' s WHERE s.project = :p')
            ->setParameter('p', $section->getProject())
            ->getSingleScalarResult();
        $section->setPosition(((int) $max) + 1);
    }

    private function log(Project $project, User $actor, string $type, string $text, ?string $quote = null): void
    {
        $this->em->persist(new Activity($project, $actor, $type, $text, $quote));
    }
}
