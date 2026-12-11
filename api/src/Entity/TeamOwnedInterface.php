<?php

namespace App\Entity;

/** Entities stored directly under a team; the team is set from the logged-in user on creation. */
interface TeamOwnedInterface
{
    public function getTeam(): ?Team;

    public function setTeam(Team $team): static;
}
