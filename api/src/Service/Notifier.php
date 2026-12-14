<?php

namespace App\Service;

use App\Entity\Comment;
use App\Entity\Task;
use App\Entity\User;
use Psr\Log\LoggerInterface;
use Symfony\Bridge\Twig\Mime\TemplatedEmail;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;

/**
 * E-mail notifications (mentions, assignments, comments on your tasks).
 * Queued during the request and sent once the response is out, only if the write succeeded.
 * One e-mail per recipient and event; pending members and those who opted out get nothing.
 */
final class Notifier
{
    /** @var array<string, array{to: User, subject: string, context: array}> */
    private array $queue = [];
    /** @var list<\Closure> */
    private array $later = [];

    public function __construct(
        private readonly MailerInterface $mailer,
        private readonly LoggerInterface $logger,
        #[Autowire('%env(FRONT_URL)%')] private readonly string $frontUrl,
        #[Autowire('%env(MAILER_FROM)%')] private readonly string $mailFrom,
        #[Autowire('%env(MAILER_DSN)%')] private readonly string $mailerDsn,
    ) {
    }

    /** Handles of "@pseudo" mentions in a text, lowercased. */
    public static function mentions(string $text): array
    {
        preg_match_all('/(?<![\w@])@([a-z0-9._-]+)/i', $text, $m);

        return array_values(array_unique(array_map(fn (string $h) => mb_strtolower(rtrim($h, '._-')), $m[1])));
    }

    public function taskUrl(Task $task): string
    {
        return rtrim($this->frontUrl, '/') . '/?tache=' . $task->getId();
    }

    public function frontUrl(): string
    {
        return rtrim($this->frontUrl, '/') . '/';
    }

    public function commented(Comment $comment, User $author, iterable $teamMembers): void
    {
        $task = $comment->getTask();
        if (!$task) {
            return;
        }
        $handles = self::mentions($comment->getBody());
        $notified = [];
        foreach ($teamMembers as $user) {
            if ($user !== $author && in_array(mb_strtolower($user->getHandle()), $handles, true)) {
                $notified[$user->getId()] = true;
                $this->queue($user, $author->getFullName() . ' t’a mentionné·e sur « ' . $task->getTitle() . ' »', [
                    'heading' => $author->getFullName() . ' t’a mentionné·e',
                    'intro' => 'Dans un commentaire sur la tâche « ' . $task->getTitle() . ' » :',
                    'quote' => $comment->getBody(),
                ], $task, $author);
            }
        }
        $assignee = $task->getAssignee();
        if ($assignee && $assignee !== $author && !isset($notified[$assignee->getId()])) {
            $this->queue($assignee, $author->getFullName() . ' a commenté « ' . $task->getTitle() . ' »', [
                'heading' => 'Nouveau commentaire sur ta tâche',
                'intro' => $author->getFullName() . ' a commenté « ' . $task->getTitle() . ' » :',
                'quote' => $comment->getBody(),
            ], $task, $author);
        }
    }

    /** Stage change by someone else: the assignee and the creator hear about it. */
    public function moved(Task $task, User $by): void
    {
        $stage = $task->getStage();
        if (!$stage) {
            return;
        }
        $done = $stage->isDone();
        $where = $task->getProject() ? ' · projet ' . $task->getProject()->getName() : '';
        $recipients = [$task->getAssignee()];
        if ($task->getCreatedBy() !== $task->getAssignee()) {
            $recipients[] = $task->getCreatedBy();
        }
        foreach ($recipients as $to) {
            if ($to === null || $to === $by) {
                continue;
            }
            $yours = $to === $task->getAssignee() ? 'ta tâche' : 'la tâche que tu as créée';
            $this->queue($to, $done
                ? $by->getFullName() . ' a terminé « ' . $task->getTitle() . ' »'
                : $by->getFullName() . ' a déplacé « ' . $task->getTitle() . ' » vers « ' . $stage->getLabel() . ' »', [
                'heading' => $done ? 'Tâche terminée' : 'Changement d’étape',
                'intro' => $by->getFullName() . ($done ? ' a terminé ' : ' a passé ') . $yours . ' « ' . $task->getTitle() . ' »'
                    . ($done ? '' : ' à l’étape « ' . $stage->getLabel() . ' »') . $where . '.',
                'quote' => null,
            ], $task, $by);
        }
    }

    /** Added to a project (by its members or an admin). */
    public function addedToProject(\App\Entity\Project $project, User $user, User $by): void
    {
        if ($user === $by || !$user->wantsEmails()) {
            return;
        }
        $this->later[] = fn () => $this->send($user, $by->getFullName() . ' t’a ajouté·e au projet « ' . $project->getName() . ' »', [
            'heading' => 'Nouveau projet partagé avec toi',
            'intro' => $by->getFullName() . ' t’a ajouté·e au projet « ' . $project->getName() . ' ». Tu vois maintenant ses tâches et tu peux y participer.',
            'quote' => null,
            'url' => $this->frontUrl(),
            'button' => 'Ouvrir Missio',
        ], $by);
    }

    public function assigned(Task $task, User $by): void
    {
        $to = $task->getAssignee();
        if (!$to || $to === $by) {
            return;
        }
        $due = $task->getDueDate()?->format('d/m/Y');
        $this->queue($to, $by->getFullName() . ' t’a confié « ' . $task->getTitle() . ' »', [
            'heading' => $by->getFullName() . ' t’a confié une tâche',
            'intro' => '« ' . $task->getTitle() . ' »'
                . ($task->getProject() ? ' · projet ' . $task->getProject()->getName() : '')
                . ($due ? ' · à faire pour le ' . $due : '')
                . ($task->isUrgent() ? ' · urgent' : ''),
            'quote' => null,
        ], $task, $by);
    }

    /** Sends right away (used by the console digest). */
    public function send(User $to, string $subject, array $context, ?User $replyTo = null): bool
    {
        if (!$to->wantsEmails() || str_starts_with($this->mailerDsn, 'null://')) {
            return false;
        }
        try {
            $email = (new TemplatedEmail())
                ->from(Address::create($this->mailFrom))
                ->to(new Address($to->getEmail(), $to->getFullName()))
                ->subject($subject)
                ->htmlTemplate('emails/notification.html.twig')
                ->textTemplate('emails/notification.txt.twig')
                ->context($context + ['name' => $to->getFullName(), 'settingsUrl' => $this->frontUrl()]);
            if ($replyTo) {
                $email->replyTo(new Address($replyTo->getEmail(), $replyTo->getFullName()));
            }
            $this->mailer->send($email);

            return true;
        } catch (\Throwable $e) {
            $this->logger->warning('Notification e-mail not sent: ' . $e->getMessage());

            return false;
        }
    }

    private function queue(User $to, string $subject, array $context, Task $task, User $from): void
    {
        if (!$to->wantsEmails() || $to->getTeam() !== $from->getTeam()) {
            return;
        }
        // Never mail anything about a task the recipient cannot open.
        if (!Access::seesTask($to, $task)) {
            return;
        }
        // Keyed by recipient + subject: the same event never sends twice.
        $this->queue[$to->getId() . '|' . $subject] = ['to' => $to, 'subject' => $subject, 'context' => $context + ['task' => $task, 'from' => $from]];
    }

    #[AsEventListener]
    public function onTerminate(TerminateEvent $event): void
    {
        $queue = $this->queue;
        $later = $this->later;
        $this->queue = $this->later = [];
        if (!$event->getResponse()->isSuccessful()) {
            return;
        }
        foreach ($later as $send) {
            $send();
        }
        foreach ($queue as $item) {
            /** @var Task $task */
            $task = $item['context']['task'];
            $from = $item['context']['from'];
            unset($item['context']['task'], $item['context']['from']);
            $this->send($item['to'], $item['subject'], $item['context'] + ['url' => $this->taskUrl($task), 'button' => 'Ouvrir la tâche'], $from);
        }
    }
}
