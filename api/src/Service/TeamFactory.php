<?php

namespace App\Service;

use App\Entity\Task;
use App\Entity\Team;
use App\Entity\User;
use App\Enum\MemberRole;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Creates a team with its default workflow and its first admin. Does not flush. */
final class TeamFactory
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserPasswordHasherInterface $hasher,
        private readonly Stages $stages,
    ) {
    }

    public function create(string $teamName, string $fullName, string $email, string $handle, string $plainPassword): User
    {
        $team = (new Team())->setName($teamName);
        $this->em->persist($team);

        $this->stages->createDefaults($team, null);

        $admin = (new User())
            ->setTeam($team)
            ->setEmail($email)
            ->setFullName($fullName)
            ->setHandle($handle)
            ->setRole(MemberRole::Admin)
            ->setAvatar(0);
        $admin->setPassword($this->hasher->hashPassword($admin, $plainPassword));
        $this->em->persist($admin);

        return $admin;
    }

    /** A personal workspace (default stages included). Does not flush. */
    public function space(string $fullName): Team
    {
        $team = (new Team())->setName('Espace de ' . $fullName);
        $this->em->persist($team);
        $this->stages->createDefaults($team, null);

        return $team;
    }

    /**
     * Moves someone out of a shared team into a workspace of their own, keeping their account and projects:
     * their own tasks without a project follow them, the team's other tasks without a project stop being theirs.
     * Flushes.
     */
    public function moveToOwnSpace(User $user): Team
    {
        $old = $user->getTeam();
        $this->em->createQuery('UPDATE ' . Task::class . ' t SET t.assignee = NULL WHERE t.assignee = :u AND t.team = :team AND t.project IS NULL AND (t.createdBy <> :u OR t.createdBy IS NULL)')
            ->setParameter('u', $user)->setParameter('team', $old)->execute();

        $team = $this->space($user->getFullName());
        $this->em->flush();

        $personal = $this->em->createQuery('SELECT t FROM ' . Task::class . ' t WHERE t.team = :team AND t.project IS NULL AND t.createdBy = :u')
            ->setParameter('team', $old)->setParameter('u', $user)->getResult();
        foreach ($personal as $task) {
            $task->setTeam($team);
            $task->setStage($this->stages->resolve($task->getStage(), $team, null));
        }
        $user->setTeam($team);
        if (!$user->isGuest()) {
            $user->setRole(MemberRole::Admin);
        }
        $this->em->flush();

        return $team;
    }

    /** "Léa Martin" / "lea.martin@x.fr" → "lea". */
    public static function handleFrom(string $source): string
    {
        $local = explode('@', $source)[0];
        $first = preg_split('/[\s._\-+0-9]+/', $local, -1, PREG_SPLIT_NO_EMPTY)[0] ?? $local;
        $ascii = strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $first));

        return preg_replace('/[^a-z0-9]/', '', $ascii) ?: 'membre';
    }
}
