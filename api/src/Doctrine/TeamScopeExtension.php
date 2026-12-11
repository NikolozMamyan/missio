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
use Doctrine\ORM\QueryBuilder;
use Symfony\Bundle\SecurityBundle\Security;

/**
 * Every API read (collections, items and IRIs sent in request bodies) only sees
 * the logged-in user's team. Guests additionally only see projects they belong to.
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
        $guest = $user->isGuest();
        $meParam = $names->generateParameterName('me');

        // Alias of the project the row hangs from (for guests), or null when not project-bound.
        $projectAlias = null;

        switch ($class) {
            case Team::class:
                $qb->andWhere("$root = :$teamParam");
                return;
            case User::class:
            case Stage::class:
                $qb->andWhere("$root.team = :$teamParam");
                return;
            case Project::class:
                $qb->andWhere("$root.team = :$teamParam");
                $projectAlias = $root;
                break;
            case Task::class:
                $qb->andWhere("$root.team = :$teamParam");
                $projectAlias = $this->join($qb, $names, "$root.project", true);
                break;
            case Section::class:
            case Activity::class:
                $projectAlias = $this->join($qb, $names, "$root.project");
                $qb->andWhere("$projectAlias.team = :$teamParam");
                break;
            case Subtask::class:
            case Comment::class:
                $task = $this->join($qb, $names, "$root.task");
                $qb->andWhere("$task.team = :$teamParam");
                $projectAlias = $this->join($qb, $names, "$task.project", true);
                break;
            default:
                return;
        }

        if ($guest && $projectAlias !== null) {
            // A guest never sees tasks without a project: those are internal to the team.
            $qb->andWhere(":$meParam MEMBER OF $projectAlias.members")->setParameter($meParam, $user);
        }
    }

    private function join(QueryBuilder $qb, QueryNameGeneratorInterface $names, string $path, bool $left = false): string
    {
        $alias = $names->generateJoinAlias('scope');
        $left ? $qb->leftJoin($path, $alias) : $qb->innerJoin($path, $alias);

        return $alias;
    }
}
