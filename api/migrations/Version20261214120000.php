<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Projects become visible to their members only (admins see all). So nobody loses a project they
 * already work in, non-guest assignees and creators of its tasks and authors of its comments become members.
 */
final class Version20261214120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Project members from existing tasks and comments';
    }

    public function up(Schema $schema): void
    {
        foreach (['t.assignee_id', 't.created_by_id'] as $col) {
            $this->addSql("INSERT IGNORE INTO project_member (project_id, user_id)
                SELECT DISTINCT t.project_id, $col FROM task t JOIN `user` u ON u.id = $col
                WHERE t.project_id IS NOT NULL AND u.role <> 'guest'");
        }
        $this->addSql('INSERT IGNORE INTO project_member (project_id, user_id)
            SELECT DISTINCT t.project_id, c.author_id FROM comment c JOIN task t ON t.id = c.task_id JOIN `user` u ON u.id = c.author_id
            WHERE t.project_id IS NOT NULL AND u.role <> \'guest\'');
        $this->addSql('INSERT IGNORE INTO project_member (project_id, user_id)
            SELECT p.id, p.created_by_id FROM project p WHERE p.created_by_id IS NOT NULL');
    }

    public function down(Schema $schema): void
    {
    }
}
