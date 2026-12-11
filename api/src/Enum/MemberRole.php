<?php

namespace App\Enum;

enum MemberRole: string
{
    /** Can create, assign and complete tasks. */
    case Member = 'member';
    /** Also manages projects, stages and members. */
    case Admin = 'admin';
    /** Sees and comments only the projects shared with them. */
    case Guest = 'guest';
}
