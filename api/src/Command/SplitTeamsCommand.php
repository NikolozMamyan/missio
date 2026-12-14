<?php

namespace App\Command;

use App\Entity\Invitation;
use App\Entity\User;
use App\Enum\MemberRole;
use App\Service\TeamFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * One-off: invitations used to put people into the inviter's team. Gives everyone but each team's
 * first admin a workspace of their own; they keep their projects and stay linked to that admin.
 */
#[AsCommand(name: 'app:split-teams', description: 'Donne à chaque membre invité son propre espace')]
final class SplitTeamsCommand extends Command
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly TeamFactory $factory,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('dry-run', null, InputOption::VALUE_NONE, 'Affiche ce qui serait fait sans rien changer');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $dry = (bool) $input->getOption('dry-run');

        /** @var User[] $users */
        $users = $this->em->getRepository(User::class)->findBy([], ['id' => 'ASC']);
        $byTeam = [];
        foreach ($users as $user) {
            $byTeam[$user->getTeam()->getId()][] = $user;
        }

        $moved = 0;
        foreach ($byTeam as $members) {
            if (count($members) < 2) {
                continue;
            }
            // The owner: first admin with an account, else the first member.
            $owner = $members[0];
            foreach ($members as $u) {
                if ($u->getRole() === MemberRole::Admin && !$u->isPending()) {
                    $owner = $u;
                    break;
                }
            }
            foreach ($members as $user) {
                if ($user === $owner) {
                    continue;
                }
                $io->writeln(sprintf('%s (#%d) quitte « %s » (reste lié à %s)', $user->getFullName(), $user->getId(), $owner->getTeam()->getName(), $owner->getFullName()));
                ++$moved;
                if ($dry) {
                    continue;
                }
                if (!$this->em->getRepository(Invitation::class)->findOneBy(['user' => $user])) {
                    $link = new Invitation($user, $owner);
                    if (!$user->isPending()) {
                        $link->accept();
                    }
                    $this->em->persist($link);
                }
                $this->factory->moveToOwnSpace($user);
            }
        }

        $io->success(($dry ? 'À séparer : ' : 'Séparés : ') . $moved);

        return Command::SUCCESS;
    }
}
