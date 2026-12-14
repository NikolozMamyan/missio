<?php

namespace App\Service;

use App\Entity\Project;
use App\Entity\Task;
use App\Entity\User;

/** Who sees what (same rules as TeamScopeExtension, for a given user rather than the logged-in one). */
final class Access
{
    public static function seesProject(User $user, Project $project): bool
    {
        return $project->getTeam() === $user->getTeam()
            && $project->getMembers()->contains($user);
    }

    public static function seesTask(User $user, Task $task): bool
    {
        if ($task->getTeam() !== $user->getTeam()) {
            return false;
        }
        $project = $task->getProject();
        if ($project) {
            return self::seesProject($user, $project);
        }
        if ($user->isGuest()) {
            return false;
        }

        return $task->getAssignee() === $user || $task->getCreatedBy() === $user;
    }
}
