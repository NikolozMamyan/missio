<?php

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Context;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Normalizer\DateTimeNormalizer;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity]
#[ORM\Index(fields: ['dueDate'])]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        new Post(security: "is_granted('ROLE_MEMBER')"),
        new Patch(security: "is_granted('ROLE_MEMBER')"),
        new Delete(security: "is_granted('ROLE_MEMBER')"),
    ],
    normalizationContext: ['groups' => ['task:read']],
    denormalizationContext: ['groups' => ['task:write']],
    order: ['position' => 'ASC', 'id' => 'DESC'],
)]
class Task implements TeamOwnedInterface
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['task:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private ?Team $team = null;

    #[ORM\Column(length: 255)]
    #[Assert\NotBlank, Assert\Length(max: 255)]
    #[Groups(['task:read', 'task:write'])]
    private string $title = '';

    /** Null = "Sans projet". */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['task:read', 'task:write'])]
    private ?Project $project = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['task:read', 'task:write'])]
    private ?Section $section = null;

    /** Set to the team's first open stage when omitted on creation. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    #[Groups(['task:read', 'task:write'])]
    private ?Stage $stage = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['task:read', 'task:write'])]
    private ?User $assignee = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['task:read'])]
    private ?User $createdBy = null;

    /** Null = "Sans échéance". */
    #[ORM\Column(type: 'date_immutable', nullable: true)]
    #[Groups(['task:read', 'task:write'])]
    #[Context(normalizationContext: [DateTimeNormalizer::FORMAT_KEY => 'Y-m-d'], denormalizationContext: [DateTimeNormalizer::FORMAT_KEY => '!Y-m-d'])]
    private ?\DateTimeImmutable $dueDate = null;

    #[ORM\Column(type: 'time_immutable', nullable: true)]
    #[Groups(['task:read', 'task:write'])]
    #[Context(normalizationContext: [DateTimeNormalizer::FORMAT_KEY => 'H:i'], denormalizationContext: [DateTimeNormalizer::FORMAT_KEY => '!H:i'])]
    private ?\DateTimeImmutable $dueTime = null;

    #[ORM\Column]
    #[Groups(['task:read', 'task:write'])]
    private bool $urgent = false;

    #[ORM\Column]
    #[Groups(['task:read', 'task:write'])]
    private int $position = 0;

    #[ORM\Column]
    #[Groups(['task:read'])]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(nullable: true)]
    #[Groups(['task:read'])]
    private ?\DateTimeImmutable $completedAt = null;

    public function __construct()
    {
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }

    public function getTeam(): ?Team { return $this->team; }
    public function setTeam(Team $team): static { $this->team = $team; return $this; }

    public function getTitle(): string { return $this->title; }
    public function setTitle(string $title): static { $this->title = trim($title); return $this; }

    public function getProject(): ?Project { return $this->project; }
    public function setProject(?Project $project): static { $this->project = $project; return $this; }

    public function getSection(): ?Section { return $this->section; }
    public function setSection(?Section $section): static { $this->section = $section; return $this; }

    public function getStage(): ?Stage { return $this->stage; }

    public function setStage(?Stage $stage): static
    {
        $this->stage = $stage;
        if ($stage) {
            $this->completedAt = $stage->isDone() ? ($this->completedAt ?? new \DateTimeImmutable()) : null;
        }
        return $this;
    }

    public function isDone(): bool { return (bool) $this->stage?->isDone(); }

    public function getAssignee(): ?User { return $this->assignee; }
    public function setAssignee(?User $assignee): static { $this->assignee = $assignee; return $this; }

    public function getCreatedBy(): ?User { return $this->createdBy; }
    public function setCreatedBy(?User $createdBy): static { $this->createdBy = $createdBy; return $this; }

    public function getDueDate(): ?\DateTimeImmutable { return $this->dueDate; }
    public function setDueDate(?\DateTimeImmutable $dueDate): static { $this->dueDate = $dueDate; return $this; }

    public function getDueTime(): ?\DateTimeImmutable { return $this->dueTime; }
    public function setDueTime(?\DateTimeImmutable $dueTime): static { $this->dueTime = $dueTime; return $this; }

    public function isUrgent(): bool { return $this->urgent; }
    public function setUrgent(bool $urgent): static { $this->urgent = $urgent; return $this; }

    public function getPosition(): int { return $this->position; }
    public function setPosition(int $position): static { $this->position = $position; return $this; }

    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }

    public function getCompletedAt(): ?\DateTimeImmutable { return $this->completedAt; }
}
