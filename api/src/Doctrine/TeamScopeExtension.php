<?php

namespace App\Doctrine;

use ApiPlatform\Doctrine\Orm\Extension\QueryCollectionExtensionInterface;
use ApiPlatform\Doctrine\Orm\Extension\QueryItemExtensionInterface;
use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use ApiPlatform\Metadata\Operation;
use App\Entity\Activity;
use App\Entity\Comment;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\Section;
use App\Entity\Stage;
use App\Entity\Subtask;
use App\Entity\Task;
use App\Entity\Team;
use App\Entity\User;
use Doctrine\ORM\QueryBuilder;
use Symfony\Bundle\SecurityBundle\Security;

/**
 * Every API read (collections, items and IRIs sent in request bodies) is scoped to the logged-in user:
 * the projects they belong to (any team: people are invited into projects across teams) and their content,
 * their own tasks without a project, their workspace's members, the people they share a project with
 * and those they invited or were invited by.
 */
final class TeamScopeExtension implements QueryCollectionExtensionInterface, QueryItemExtensionInterface
{
    public function __construct(private readonly Security $security)
    {
    }

    public function applyToCollection(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $resourceClass, ?Operation $operation = null, array $context = []): void
    {
        $this->apply($qb, $names, $resourceClass);
    }

    public function applyToItem(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $resourceClass, array $identifiers, ?Operation $operation = null, array $context = []): void
    {
        $this->apply($qb, $names, $resourceClass);
    }

    private function apply(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $class): void
    {
        $user = $this->security->getUser();
        $root = $qb->getRootAliases()[0];

        if (!$user instanceof User) {
            $qb->andWhere('1 = 0');
            return;
        }

        $teamParam = $names->generateParameterName('team');
        $meParam = $names->generateParameterName('me');

        // Alias of the project the row hangs from, null when not project-bound.
        $projectAlias = null;
        // Alias of the task the row is (or hangs from): tasks without a project are personal.
        $taskAlias = null;

        switch ($class) {
            case Team::class:
                $qb->andWhere("$root = :$teamParam")->setParameter($teamParam, $user->getTeam());
                return;
            case User::class:
                // Own workspace, people met in a shared project, and those one invited or was invited by.
                $sp = $names->generateJoinAlias('shared');
                $iv = $names->generateJoinAlias('invite');
                $qb->andWhere("$root.team = :$teamParam OR EXISTS (SELECT $sp.id FROM " . Project::class . " $sp"
                    . " WHERE :$meParam MEMBER OF $sp.members AND $root MEMBER OF $sp.members)"
                    . " OR EXISTS (SELECT $iv.id FROM " . Invitation::class . " $iv"
                    . " WHERE ($iv.user = $root AND $iv.invitedBy = :$meParam) OR ($iv.user = :$meParam AND $iv.invitedBy = $root))")
                    ->setParameter($meParam, $user)->setParameter($teamParam, $user->getTeam());
                return;
            case Stage::class:
                // The team's stages (tasks without a project) and those of the user's projects.
                $p = $this->join($qb, $names, "$root.project", true);
                $qb->andWhere("($p.id IS NULL AND $root.team = :$teamParam) OR ($p.id IS NOT NULL AND :$meParam MEMBER OF $p.members)")
                    ->setParameter($meParam, $user)->setParameter($teamParam, $user->getTeam());
                return;
            case Project::class:
                $projectAlias = $root;
                break;
            case Task::class:
                $projectAlias = $this->join($qb, $names, "$root.project", true);
                $taskAlias = $root;
                break;
            case Section::class:
            case Activity::class:
                $projectAlias = $this->join($qb, $names, "$root.project");
                break;
            case Subtask::class:
            case Comment::class:
                $taskAlias = $this->join($qb, $names, "$root.task");
                $projectAlias = $this->join($qb, $names, "$taskAlias.project", true);
                break;
            default:
                return;
        }

        // Projects are shared by membership only, whatever team the member comes from.
        $qb->setParameter($meParam, $user);
        if ($taskAlias === null || $user->isGuest()) {
            // A guest never sees tasks without a project.
            $qb->andWhere(":$meParam MEMBER OF $projectAlias.members");
            return;
        }
        // Tasks of the user's projects, plus their own tasks without a project (created by or for them).
        $qb->andWhere("($projectAlias.id IS NOT NULL AND :$meParam MEMBER OF $projectAlias.members)"
            . " OR ($projectAlias.id IS NULL AND ($taskAlias.assignee = :$meParam OR $taskAlias.createdBy = :$meParam))");
    }

    private function join(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $path, bool $left = false): string
    {
        $alias = $names->generateJoinAlias('scope');
        $left ? $qb->leftJoin($path, $alias) : $qb->innerJoin($path, $alias);

        return $alias;
    }
}
