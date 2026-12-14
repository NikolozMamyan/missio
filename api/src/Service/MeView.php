<?php

namespace App\Service;

use App\Entity\User;

/** Payload describing the logged-in user, returned by the auth endpoints. */
final class MeView
{
    public static function of(User $user): array
    {
        return [
            '@id' => '/api/users/' . $user->getId(),
            'id' => $user->getId(),
            'email' => $user->getEmail(),
            'handle' => $user->getHandle(),
            'fullName' => $user->getFullName(),
            'initials' => $user->getInitials(),
            'role' => $user->getRole()->value,
            'emailNotifications' => $user->hasEmailNotifications(),
            'team' => ['@id' => '/api/teams/' . $user->getTeam()?->getId(), 'name' => $user->getTeam()?->getName()],
        ];
    }
}
