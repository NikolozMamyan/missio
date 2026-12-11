<?php

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Validator\Constraints as Assert;

/**
 * Board column of a project's workflow ("À faire", "En cours", …).
 * Each project has its own stages; those without a project serve tasks that have none.
 * Each set has exactly one "done" stage; it is created with the set and cannot be deleted.
 */
#[ORM\Entity]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        new Post(security: "is_granted('ROLE_MEMBER')", denormalizationContext: ['groups' => ['stage:write', 'stage:create']]),
        new Patch(security: "is_granted('ROLE_MEMBER')"),
        new Delete(security: "is_granted('ROLE_MEMBER') and not object.isDone()"),
    ],
    normalizationContext: ['groups' => ['stage:read']],
    denormalizationContext: ['groups' => ['stage:write']],
    order: ['position' => 'ASC'],
)]
class Stage implements TeamOwnedInterface
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['stage:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private ?Team $team = null;

    /** Null = the team's stages for tasks without a project. Set on creation only. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'CASCADE')]
    #[Groups(['stage:read', 'stage:create'])]
    private ?Project $project = null;

    #[ORM\Column(length: 60)]
    #[Assert\NotBlank, Assert\Length(max: 60)]
    #[Groups(['stage:read', 'stage:write'])]
    private string $label = '';

    #[ORM\Column(length: 7)]
    #[Assert\CssColor(formats: Assert\CssColor::HEX_LONG)]
    #[Groups(['stage:read', 'stage:write'])]
    private string $color = '#9C9AA3';

    #[ORM\Column]
    #[Groups(['stage:read', 'stage:write'])]
    private int $position = 0;

    #[ORM\Column(name: 'is_done')]
    #[Groups(['stage:read'])]
    private bool $done = false;

    public function getId(): ?int { return $this->id; }

    public function getTeam(): ?Team { return $this->team; }
    public function setTeam(Team $team): static { $this->team = $team; return $this; }

    public function getProject(): ?Project { return $this->project; }
    public function setProject(?Project $project): static { $this->project = $project; return $this; }

    public function getLabel(): string { return $this->label; }
    public function setLabel(string $label): static { $this->label = $label; return $this; }

    public function getColor(): string { return $this->color; }
    public function setColor(string $color): static { $this->color = $color; return $this; }

    public function getPosition(): int { return $this->position; }
    public function setPosition(int $position): static { $this->position = $position; return $this; }

    public function isDone(): bool { return $this->done; }
    public function setDone(bool $done): static { $this->done = $done; return $this; }
}
