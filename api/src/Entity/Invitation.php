<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Secret link letting an invited (pending) user set their password.
 * Not an API resource: created by InvitationController, consumed by AuthController.
 */
#[ORM\Entity]
#[ORM\UniqueConstraint(fields: ['token'])]
class Invitation
{
    public const VALIDITY = '+14 days';

    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    private ?int $id = null;

    #[ORM\OneToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $invitedBy;

    #[ORM\Column(length: 64)]
    private string $token;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $acceptedAt = null;

    public function __construct(User $user, ?User $invitedBy)
    {
        $this->user = $user;
        $this->invitedBy = $invitedBy;
        $this->token = bin2hex(random_bytes(32));
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getUser(): User { return $this->user; }
    public function getInvitedBy(): ?User { return $this->invitedBy; }
    public function getToken(): string { return $this->token; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
    public function getAcceptedAt(): ?\DateTimeImmutable { return $this->acceptedAt; }

    public function isUsable(): bool
    {
        return $this->acceptedAt === null && $this->createdAt->modify(self::VALIDITY) > new \DateTimeImmutable();
    }

    public function accept(): static
    {
        $this->acceptedAt = new \DateTimeImmutable();
        return $this;
    }
}
