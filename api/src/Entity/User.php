<?php

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use App\Enum\MemberRole;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Validator\Constraints\UniqueEntity;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Validator\Constraints as Assert;

/**
 * Team member. Created by registration or by an invitation; an invited member
 * has no password until the invitation is accepted ("pending").
 */
#[ORM\Entity]
#[ORM\Table(name: '`user`')]
#[ORM\UniqueConstraint(fields: ['email'])]
#[ORM\UniqueConstraint(fields: ['team', 'handle'])]
#[UniqueEntity('email', message: 'Cette adresse e-mail a déjà un compte.')]
#[UniqueEntity(fields: ['team', 'handle'], message: 'Ce @pseudo est déjà utilisé.', errorPath: 'handle')]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        // Admins edit their own team's members only (people from other teams can share a project).
        new Patch(security: "object == user or (is_granted('ROLE_ADMIN') and object.getTeam() == user.getTeam())"),
        // No Delete: removing someone from the team keeps their account (TeamMemberController).
    ],
    normalizationContext: ['groups' => ['user:read']],
    denormalizationContext: ['groups' => ['user:write']],
    order: ['createdAt' => 'ASC', 'id' => 'ASC'],
)]
class User implements UserInterface, PasswordAuthenticatedUserInterface, TeamOwnedInterface
{
    public const AVATARS = [
        ['#FFD9C7', '#5A2410'], ['#CDE7FF', '#0F3557'], ['#D6F0D2', '#1D4A17'], ['#E6D9FF', '#3A1F73'],
        ['#FFE69C', '#5C4300'], ['#C9F0E6', '#0B4A3F'], ['#FFD6E5', '#6B1235'], ['#FCE3C0', '#5E3A00'],
    ];

    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['user:read', 'me:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    #[Groups(['user:read', 'me:read'])]
    private ?Team $team = null;

    #[ORM\Column(length: 180)]
    #[Assert\NotBlank, Assert\Email]
    #[Groups(['user:read', 'me:read'])]
    private string $email = '';

    #[ORM\Column(nullable: true)]
    private ?string $password = null;

    #[ORM\Column(length: 40)]
    #[Assert\NotBlank, Assert\Length(max: 40), Assert\Regex('/^[a-z0-9._-]+$/', message: 'Lettres minuscules, chiffres, « . », « _ » ou « - » uniquement.')]
    #[Groups(['user:read', 'user:write', 'me:read'])]
    private string $handle = '';

    #[ORM\Column(length: 120)]
    #[Assert\NotBlank, Assert\Length(max: 120)]
    #[Groups(['user:read', 'user:write', 'me:read'])]
    private string $fullName = '';

    #[ORM\Column(enumType: MemberRole::class)]
    #[Groups(['user:read', 'me:read'])]
    private MemberRole $role = MemberRole::Member;

    #[ORM\Column(length: 7)]
    #[Groups(['user:read', 'me:read'])]
    private string $avatarBg = '#E9E3FF';

    #[ORM\Column(length: 7)]
    #[Groups(['user:read', 'me:read'])]
    private string $avatarFg = '#35207A';

    /** Mentions, new assignments and the daily digest by e-mail. */
    #[ORM\Column(options: ['default' => true])]
    #[Groups(['me:read'])]
    private bool $emailNotifications = true;

    #[ORM\Column]
    #[Groups(['user:read'])]
    private \DateTimeImmutable $createdAt;

    public function __construct()
    {
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }

    public function getTeam(): ?Team { return $this->team; }
    public function setTeam(Team $team): static { $this->team = $team; return $this; }

    public function getEmail(): string { return $this->email; }
    public function setEmail(string $email): static { $this->email = mb_strtolower(trim($email)); return $this; }

    public function getPassword(): ?string { return $this->password; }
    public function setPassword(?string $password): static { $this->password = $password; return $this; }

    /** Invited but has not accepted the invitation yet. */
    #[Groups(['user:read'])]
    public function isPending(): bool { return $this->password === null; }

    public function getHandle(): string { return $this->handle; }
    public function setHandle(string $handle): static { $this->handle = $handle; return $this; }

    public function getFullName(): string { return $this->fullName; }
    public function setFullName(string $fullName): static { $this->fullName = trim($fullName); return $this; }

    #[Groups(['user:read', 'me:read'])]
    public function getInitials(): string
    {
        $words = preg_split('/\s+/', trim($this->fullName), -1, PREG_SPLIT_NO_EMPTY) ?: [''];
        $second = isset($words[1]) ? mb_substr($words[1], 0, 1) : mb_substr($words[0], 1, 1);

        return mb_strtoupper(mb_substr($words[0], 0, 1) . $second);
    }

    public function getRole(): MemberRole { return $this->role; }
    public function setRole(MemberRole $role): static { $this->role = $role; return $this; }

    public function getAvatarBg(): string { return $this->avatarBg; }
    public function getAvatarFg(): string { return $this->avatarFg; }

    public function setAvatar(int $index): static
    {
        [$this->avatarBg, $this->avatarFg] = self::AVATARS[$index % count(self::AVATARS)];
        return $this;
    }

    public function wantsEmails(): bool { return $this->emailNotifications && !$this->isPending(); }
    public function hasEmailNotifications(): bool { return $this->emailNotifications; }
    public function setEmailNotifications(bool $on): static { $this->emailNotifications = $on; return $this; }

    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }

    public function getUserIdentifier(): string { return $this->email; }

    public function getRoles(): array
    {
        return match ($this->role) {
            MemberRole::Admin => ['ROLE_ADMIN'],
            MemberRole::Member => ['ROLE_MEMBER'],
            MemberRole::Guest => ['ROLE_USER'],
        };
    }

    public function isGuest(): bool { return $this->role === MemberRole::Guest; }

    public function eraseCredentials(): void {}
}
