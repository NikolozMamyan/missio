<?php

namespace App\Doctrine;

use ApiPlatform\Doctrine\Orm\Extension\QueryCollectionExtensionInterface;
use ApiPlatform\Doctrine\Orm\Extension\QueryItemExtensionInterface;
use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use ApiPlatform\Metadata\Operation;
use App\Entity\Activity;
use App\Entity\Comment;
use App\Entity\Project;
use App\Entity\Section;
use App\Entity\Stage;
use App\Entity\Subtask;
use App\Entity\Task;
use App\Entity\Team;
use App\Entity\User;
use App\Enum\MemberRole;
use Doctrine\ORM\QueryBuilder;
use Symfony\Bundle\SecurityBundle\Security;

/**
 * Every API read (collections, items and IRIs sent in request bodies) only sees
 * the logged-in user's team. Below admin, a user only sees the projects they belong to
 * (and their content), plus their own tasks without a project.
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
        $qb->setParameter($teamParam, $user->getTeam());
        $meParam = $names->generateParameterName('me');

        // Alias of the project the row hangs from, null when not project-bound.
        $projectAlias = null;
        // Alias of the task the row is (or hangs from): tasks without a project are personal.
        $taskAlias = null;

        switch ($class) {
            case Team::class:
                $qb->andWhere("$root = :$teamParam");
                return;
            case User::class:
                $qb->andWhere("$root.team = :$teamParam");
                return;
            case Stage::class:
                $qb->andWhere("$root.team = :$teamParam");
                if (!$this->seesAll($user)) {
                    $p = $this->join($qb, $names, "$root.project", true);
                    $qb->andWhere("$p.id IS NULL OR :$meParam MEMBER OF $p.members")->setParameter($meParam, $user);
                }
                return;
            case Project::class:
                $qb->andWhere("$root.team = :$teamParam");
                $projectAlias = $root;
                break;
            case Task::class:
                $qb->andWhere("$root.team = :$teamParam");
                $projectAlias = $this->join($qb, $names, "$root.project", true);
                $taskAlias = $root;
                break;
            case Section::class:
            case Activity::class:
                $projectAlias = $this->join($qb, $names, "$root.project");
                $qb->andWhere("$projectAlias.team = :$teamParam");
                break;
            case Subtask::class:
            case Comment::class:
                $taskAlias = $this->join($qb, $names, "$root.task");
                $qb->andWhere("$taskAlias.team = :$teamParam");
                $projectAlias = $this->join($qb, $names, "$taskAlias.project", true);
                break;
            default:
                return;
        }

        if ($this->seesAll($user)) {
            return;
        }
        $qb->setParameter($meParam, $user);
        if ($taskAlias === null || $user->isGuest()) {
            // Projects shared with the user only; a guest never sees tasks without a project.
            $qb->andWhere(":$meParam MEMBER OF $projectAlias.members");
            return;
        }
        // Tasks of the user's projects, plus their own tasks without a project (created by or for them).
        $qb->andWhere("($projectAlias.id IS NOT NULL AND :$meParam MEMBER OF $projectAlias.members)"
            . " OR ($projectAlias.id IS NULL AND ($taskAlias.assignee = :$meParam OR $taskAlias.createdBy = :$meParam))");
    }

    /** Admins manage the whole team, so they see every project. */
    private function seesAll(User $user): bool
    {
        return $user->getRole() === MemberRole::Admin;
    }

    private function join(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $path, bool $left = false): string
    {
        $alias = $names->generateJoinAlias('scope');
        $left ? $qb->leftJoin($path, $alias) : $qb->innerJoin($path, $alias);

        return $alias;
    }
}
