<?php

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\Patch;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Validator\Constraints as Assert;

/** Workspace: every user, project, stage and task belongs to one team. */
#[ORM\Entity]
#[ApiResource(
    operations: [
        new Get(security: 'object == user.getTeam()'),
        new Patch(security: "is_granted('ROLE_ADMIN') and object == user.getTeam()"),
    ],
    normalizationContext: ['groups' => ['team:read']],
    denormalizationContext: ['groups' => ['team:write']],
)]
class Team
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['team:read', 'me:read'])]
    private ?int $id = null;

    #[ORM\Column(length: 120)]
    #[Assert\NotBlank, Assert\Length(max: 120)]
    #[Groups(['team:read', 'team:write', 'me:read'])]
    private string $name = '';

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct()
    {
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }

    public function getName(): string { return $this->name; }
    public function setName(string $name): static { $this->name = $name; return $this; }

    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
