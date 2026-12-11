<?php

namespace App\EventListener;

use App\Entity\Project;
use App\Entity\Task;
use App\Service\Stages;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsEntityListener;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Events;

/**
 * A deleted project takes its stages with it: its tasks become "Sans projet",
 * so they move to the matching stage of the team's own set first.
 */
#[AsEntityListener(event: Events::preRemove, entity: Project::class)]
final class ProjectRemoveListener
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Stages $stages,
    ) {
    }

    public function preRemove(Project $project): void
    {
        foreach ($this->em->getRepository(Task::class)->findBy(['project' => $project]) as $task) {
            $task->setProject(null)->setSection(null);
            $task->setStage($this->stages->resolve($task->getStage(), $project->getTeam(), null));
        }
    }
}
