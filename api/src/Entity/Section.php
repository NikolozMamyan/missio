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

/** Group of tasks inside a project (e.g. "Logistique", "Programme"). */
#[ORM\Entity]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        new Post(security: "is_granted('ROLE_MEMBER')"),
        new Patch(security: "is_granted('ROLE_MEMBER')"),
        new Delete(security: "is_granted('ROLE_MEMBER')"),
    ],
    normalizationContext: ['groups' => ['section:read']],
    denormalizationContext: ['groups' => ['section:write']],
    order: ['position' => 'ASC', 'id' => 'ASC'],
)]
class Section
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['section:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    #[Assert\NotNull]
    #[Groups(['section:read', 'section:write'])]
    private ?Project $project = null;

    #[ORM\Column(length: 80)]
    #[Assert\NotBlank, Assert\Length(max: 80)]
    #[Groups(['section:read', 'section:write'])]
    private string $name = '';

    #[ORM\Column]
    #[Groups(['section:read', 'section:write'])]
    private int $position = 0;

    public function getId(): ?int { return $this->id; }

    public function getProject(): ?Project { return $this->project; }
    public function setProject(Project $project): static { $this->project = $project; return $this; }

    public function getName(): string { return $this->name; }
    public function setName(string $name): static { $this->name = trim($name); return $this; }

    public function getPosition(): int { return $this->position; }
    public function setPosition(int $position): static { $this->position = $position; return $this; }
}
