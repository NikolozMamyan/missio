<?php

namespace App\Service;

use App\Entity\Stage;
use App\Entity\Team;
use App\Entity\User;
use App\Enum\MemberRole;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Creates a team with its default workflow and its first admin. Does not flush. */
final class TeamFactory
{
    public const DEFAULT_STAGES = [
        ['À faire', '#9C9AA3', false],
        ['En cours', '#4B3FE0', false],
        ['Terminé', '#0E8F7E', true],
    ];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserPasswordHasherInterface $hasher,
    ) {
    }

    public function create(string $teamName, string $fullName, string $email, string $handle, string $plainPassword): User
    {
        $team = (new Team())->setName($teamName);
        $this->em->persist($team);

        foreach (self::DEFAULT_STAGES as $i => [$label, $color, $done]) {
            $this->em->persist((new Stage())->setTeam($team)->setLabel($label)->setColor($color)->setPosition($i)->setDone($done));
        }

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

    /** "Léa Martin" / "lea.martin@x.fr" → "lea". */
    public static function handleFrom(string $source): string
    {
        $local = explode('@', $source)[0];
        $first = preg_split('/[\s._\-+0-9]+/', $local, -1, PREG_SPLIT_NO_EMPTY)[0] ?? $local;
        $ascii = strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $first));

        return preg_replace('/[^a-z0-9]/', '', $ascii) ?: 'membre';
    }
}
