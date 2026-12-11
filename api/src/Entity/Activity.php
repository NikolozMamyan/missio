<?php

namespace App\Entity;

use ApiPlatform\Doctrine\Orm\Filter\SearchFilter;
use ApiPlatform\Metadata\ApiFilter;
use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;

/** Project activity feed entry, written by the server ("a terminé « … »"). Read-only in the API. */
#[ORM\Entity]
#[ORM\Index(fields: ['createdAt'])]
#[ApiResource(
    operations: [new GetCollection(), new Get()],
    normalizationContext: ['groups' => ['activity:read']],
    order: ['createdAt' => 'DESC', 'id' => 'DESC'],
)]
#[ApiFilter(SearchFilter::class, properties: ['project' => 'exact'])]
class Activity
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    #[Groups(['activity:read'])]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    #[Groups(['activity:read'])]
    private ?Project $project = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    #[Groups(['activity:read'])]
    private ?User $actor = null;

    /** task.created, task.completed, comment.created, project.created, member.invited, member.joined */
    #[ORM\Column(length: 40)]
    #[Groups(['activity:read'])]
    private string $type = '';

    /** Sentence without the actor's name, e.g. "a terminé « Relancer le traiteur »". */
    #[ORM\Column(length: 500)]
    #[Groups(['activity:read'])]
    private string $text = '';

    #[ORM\Column(type: 'text', nullable: true)]
    #[Groups(['activity:read'])]
    private ?string $quote = null;

    #[ORM\Column]
    #[Groups(['activity:read'])]
    private \DateTimeImmutable $createdAt;

    public function __construct(Project $project, ?User $actor, string $type, string $text, ?string $quote = null)
    {
        $this->project = $project;
        $this->actor = $actor;
        $this->type = $type;
        $this->text = mb_substr($text, 0, 500);
        $this->quote = $quote;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getProject(): ?Project { return $this->project; }
    public function getActor(): ?User { return $this->actor; }
    public function getType(): string { return $this->type; }
    public function getText(): string { return $this->text; }
    public function getQuote(): ?string { return $this->quote; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }

    /** Used by the demo loader to backdate entries. */
    public function setCreatedAt(\DateTimeImmutable $createdAt): static { $this->createdAt = $createdAt; return $this; }
}
