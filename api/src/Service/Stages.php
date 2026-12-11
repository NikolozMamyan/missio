<?php

namespace App\Service;

use App\Entity\Project;
use App\Entity\Stage;
use App\Entity\Team;
use Doctrine\ORM\EntityManagerInterface;

/** Each project has its own stages; stages without a project serve tasks that have none. */
final class Stages
{
    public const DEFAULTS = [
        ['À faire', '#9C9AA3', false],
        ['En cours', '#4B3FE0', false],
        ['Terminé', '#0E8F7E', true],
    ];

    public function __construct(private readonly EntityManagerInterface $em)
    {
    }

    /** Persists the default stages of a new team (project null) or a new project. */
    public function createDefaults(Team $team, ?Project $project): array
    {
        $stages = [];
        foreach (self::DEFAULTS as $i => [$label, $color, $done]) {
            $stage = (new Stage())->setTeam($team)->setProject($project)->setLabel($label)->setColor($color)->setPosition($i)->setDone($done);
            $this->em->persist($stage);
            $stages[] = $stage;
        }

        return $stages;
    }

    /** @return Stage[] ordered, done last; a project without stages of its own falls back to the team's. */
    public function of(Team $team, ?Project $project): array
    {
        $repo = $this->em->getRepository(Stage::class);
        $stages = $project ? $repo->findBy(['team' => $team, 'project' => $project], ['position' => 'ASC']) : [];
        if (!$stages) {
            $stages = $repo->findBy(['team' => $team, 'project' => null], ['position' => 'ASC']);
        }
        usort($stages, fn (Stage $a, Stage $b) => [$a->isDone(), $a->getPosition()] <=> [$b->isDone(), $b->getPosition()]);

        return $stages;
    }

    /** The stage of the project's set matching $current (done, then same label), else its first open one. */
    public function resolve(?Stage $current, Team $team, ?Project $project): ?Stage
    {
        $stages = $this->of($team, $project);
        if ($current && in_array($current, $stages, true)) {
            return $current;
        }
        foreach ($stages as $s) {
            if ($current && ($current->isDone() ? $s->isDone() : (!$s->isDone() && mb_strtolower($s->getLabel()) === mb_strtolower($current->getLabel())))) {
                return $s;
            }
        }
        foreach ($stages as $s) {
            if (!$s->isDone()) {
                return $s;
            }
        }

        return $stages[0] ?? null;
    }
}
