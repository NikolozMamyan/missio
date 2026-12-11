<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Stages become per project. A project with tasks gets a copy of the team's stages (its tasks follow);
 * an empty project gets the default set. The team's own stages stay for tasks without a project.
 */
final class Version20261211113326 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Stages per project';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE stage ADD project_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE stage ADD CONSTRAINT FK_C27C9369166D1F9C FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE');
        $this->addSql('CREATE INDEX IDX_C27C9369166D1F9C ON stage (project_id)');
    }

    public function postUp(Schema $schema): void
    {
        $db = $this->connection;
        foreach ($db->fetchAllAssociative('SELECT id, team_id FROM project') as $project) {
            $hasTasks = (int) $db->fetchOne('SELECT COUNT(*) FROM task WHERE project_id = ?', [$project['id']]) > 0;
            $source = $hasTasks
                ? $db->fetchAllAssociative('SELECT id, label, color, position, is_done FROM stage WHERE team_id = ? AND project_id IS NULL ORDER BY position', [$project['team_id']])
                : [
                    ['id' => null, 'label' => 'À faire', 'color' => '#9C9AA3', 'position' => 0, 'is_done' => 0],
                    ['id' => null, 'label' => 'En cours', 'color' => '#4B3FE0', 'position' => 1, 'is_done' => 0],
                    ['id' => null, 'label' => 'Terminé', 'color' => '#0E8F7E', 'position' => 2, 'is_done' => 1],
                ];
            foreach ($source as $stage) {
                $db->insert('stage', [
                    'team_id' => $project['team_id'], 'project_id' => $project['id'], 'label' => $stage['label'],
                    'color' => $stage['color'], 'position' => $stage['position'], 'is_done' => $stage['is_done'],
                ]);
                if ($stage['id'] !== null) {
                    $db->executeStatement('UPDATE task SET stage_id = ? WHERE project_id = ? AND stage_id = ?', [$db->lastInsertId(), $project['id'], $stage['id']]);
                }
            }
        }
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DELETE FROM stage WHERE project_id IS NOT NULL'); // tasks on them are lost: irreversible in practice
        $this->addSql('ALTER TABLE stage DROP FOREIGN KEY FK_C27C9369166D1F9C');
        $this->addSql('DROP INDEX IDX_C27C9369166D1F9C ON stage');
        $this->addSql('ALTER TABLE stage DROP project_id');
    }
}
