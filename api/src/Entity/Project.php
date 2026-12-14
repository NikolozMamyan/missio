<?php

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Validator\Constraints\UniqueEntity;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Validator\Constraints as Assert;

/** Shared project ("projet commun"), referenced in quick-add with #tag. */
#[ORM\Entity]
#[ORM\UniqueConstraint(fields: ['team', 'tag'])]
#[UniqueEntity(fields: ['team', 'tag'], message: 'Ce #tag est déjà utilisé par un autre projet.', errorPath: 'tag')]
#[ApiResource(
    operations: [
        new GetCollection(),
        new Get(),
        new Post(security: "is_granted('ROLE_MEMBER')"),
        // Renaming and deleting: admins of the project's team and the project's creator.
        new Patch(security: "(is_granted('ROLE_ADMIN') and object.getTeam() == user.getTeam()) or (is_granted('ROLE_MEMBER') and object.getCreatedBy() == user)"),
        new Delete(security: "(is_granted('ROLE_ADMIN') and object.getTeam() == user.getTeam()) or (is_granted('ROLE_MEMBER') and object.getCreatedBy() == user)"),
    ],
    normalizationContext: ['groups' => ['project:read']],
    denormalizationContext: ['groups' => ['project:write']],
    order: ['createdAt' => 'ASC', 'id' => 'ASC'],
)]
class Project implements TeamOwnedInterface
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['project:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private ?Team $team = null;

    #[ORM\Column(length: 120)]
    #[Assert\NotBlank, Assert\Length(max: 120)]
    #[Groups(['project:read', 'project:write'])]
    private string $name = '';

    #[ORM\Column(length: 40)]
    #[Assert\NotBlank, Assert\Length(max: 40), Assert\Regex('/^[a-z0-9-]+$/', message: 'Lettres minuscules, chiffres ou « - » uniquement.')]
    #[Groups(['project:read', 'project:write'])]
    private string $tag = '';

    #[ORM\Column(length: 7)]
    #[Assert\CssColor(formats: Assert\CssColor::HEX_LONG)]
    #[Groups(['project:read', 'project:write'])]
    private string $color = '#4B3FE0';

    /** @var Collection<int, User> */
    #[ORM\ManyToMany(targetEntity: User::class)]
    #[ORM\JoinTable(name: 'project_member')]
    #[Groups(['project:read', 'project:write'])]
    private Collection $members;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['project:read'])]
    private ?User $createdBy = null;

    #[ORM\Column]
    #[Groups(['project:read'])]
    private \DateTimeImmutable $createdAt;

    public function __construct()
    {
        $this->members = new ArrayCollection();
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }

    public function getTeam(): ?Team { return $this->team; }
    public function setTeam(Team $team): static { $this->team = $team; return $this; }

    public function getName(): string { return $this->name; }
    public function setName(string $name): static { $this->name = trim($name); return $this; }

    public function getTag(): string { return $this->tag; }
    public function setTag(string $tag): static { $this->tag = $tag; return $this; }

    public function getColor(): string { return $this->color; }
    public function setColor(string $color): static { $this->color = $color; return $this; }

    /** @return Collection<int, User> */
    public function getMembers(): Collection { return $this->members; }

    public function addMember(User $user): static
    {
        if (!$this->members->contains($user)) {
            $this->members->add($user);
        }
        return $this;
    }

    public function removeMember(User $user): static
    {
        $this->members->removeElement($user);
        return $this;
    }

    public function getCreatedBy(): ?User { return $this->createdBy; }
    public function setCreatedBy(?User $createdBy): static { $this->createdBy = $createdBy; return $this; }

    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
