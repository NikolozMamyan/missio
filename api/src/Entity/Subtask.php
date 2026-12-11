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

#[ORM\Entity]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        new Post(security: "is_granted('ROLE_MEMBER')"),
        new Patch(security: "is_granted('ROLE_MEMBER')"),
        new Delete(security: "is_granted('ROLE_MEMBER')"),
    ],
    normalizationContext: ['groups' => ['subtask:read']],
    denormalizationContext: ['groups' => ['subtask:write']],
    order: ['position' => 'ASC', 'id' => 'ASC'],
)]
class Subtask
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['subtask:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    #[Assert\NotNull]
    #[Groups(['subtask:read', 'subtask:write'])]
    private ?Task $task = null;

    #[ORM\Column(length: 255)]
    #[Assert\NotBlank, Assert\Length(max: 255)]
    #[Groups(['subtask:read', 'subtask:write'])]
    private string $title = '';

    #[ORM\Column]
    #[Groups(['subtask:read', 'subtask:write'])]
    private bool $done = false;

    #[ORM\Column]
    #[Groups(['subtask:read', 'subtask:write'])]
    private int $position = 0;

    public function getId(): ?int { return $this->id; }

    public function getTask(): ?Task { return $this->task; }
    public function setTask(Task $task): static { $this->task = $task; return $this; }

    public function getTitle(): string { return $this->title; }
    public function setTitle(string $title): static { $this->title = trim($title); return $this; }

    public function isDone(): bool { return $this->done; }
    public function setDone(bool $done): static { $this->done = $done; return $this; }

    public function getPosition(): int { return $this->position; }
    public function setPosition(int $position): static { $this->position = $position; return $this; }
}
