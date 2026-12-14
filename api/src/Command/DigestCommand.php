<?php

namespace App\Command;

use App\Entity\Task;
use App\Entity\User;
use App\Service\Notifier;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/** Morning e-mail: each member's open tasks that are late or due today. Meant for a daily cron. */
#[AsCommand(name: 'app:digest', description: 'Envoie le récapitulatif quotidien des tâches en retard ou du jour')]
final class DigestCommand extends Command
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Notifier $notifier,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('dry-run', null, InputOption::VALUE_NONE, 'Affiche les destinataires sans envoyer');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $dry = (bool) $input->getOption('dry-run');
        $today = new \DateTimeImmutable('today');

        /** @var Task[] $tasks */
        $tasks = $this->em->createQuery(
            'SELECT t, u, p FROM ' . Task::class . ' t JOIN t.stage s JOIN t.assignee u LEFT JOIN t.project p
             WHERE s.done = false AND t.dueDate IS NOT NULL AND t.dueDate <= :today AND u.emailNotifications = true AND u.password IS NOT NULL
             ORDER BY t.dueDate ASC, t.dueTime ASC, t.urgent DESC'
        )->setParameter('today', $today, 'date_immutable')->getResult();

        $byUser = [];
        foreach ($tasks as $task) {
            $user = $task->getAssignee();
            if ($user->isGuest() && !$task->getProject()?->getMembers()->contains($user)) {
                continue;
            }
            $byUser[$user->getId()]['user'] = $user;
            $byUser[$user->getId()]['tasks'][] = $task;
        }

        $sent = 0;
        foreach ($byUser as ['user' => $user, 'tasks' => $list]) {
            /** @var User $user */
            $late = count(array_filter($list, fn (Task $t) => $t->getDueDate() < $today));
            $count = count($list);
            if ($dry) {
                $io->writeln(sprintf('%s : %d tâche(s), dont %d en retard', $user->getEmail(), $count, $late));
                continue;
            }
            $items = array_map(fn (Task $t) => [
                'title' => $t->getTitle(),
                'url' => $this->notifier->taskUrl($t),
                'late' => $t->getDueDate() < $today,
                'meta' => implode(' · ', array_filter([
                    $t->getDueDate() < $today ? 'En retard depuis le ' . $t->getDueDate()->format('d/m') : 'Aujourd’hui' . ($t->getDueTime() ? ' à ' . $t->getDueTime()->format('H:i') : ''),
                    $t->getProject()?->getName(),
                    $t->isUrgent() ? 'Urgent' : null,
                ])),
            ], $list);
            $subject = $count > 1 ? "$count tâches t’attendent aujourd’hui" : '1 tâche t’attend aujourd’hui';
            $ok = $this->notifier->send($user, $subject, [
                'heading' => 'Ta journée sur Missio',
                'intro' => $late ? sprintf('%d à faire, dont %d en retard.', $count, $late) : sprintf('%d à faire aujourd’hui.', $count),
                'quote' => null,
                'items' => $items,
                'url' => $this->notifier->frontUrl(),
                'button' => 'Ouvrir Missio',
            ]);
            $sent += (int) $ok;
        }

        $io->success($dry ? count($byUser) . ' destinataire(s).' : "$sent e-mail(s) envoyé(s).");

        return Command::SUCCESS;
    }
}
