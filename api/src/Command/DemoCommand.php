<?php

namespace App\Command;

use App\Entity\Activity;
use App\Entity\Comment;
use App\Entity\Invitation;
use App\Entity\Project;
use App\Entity\Section;
use App\Entity\Stage;
use App\Entity\Subtask;
use App\Entity\Task;
use App\Entity\Team;
use App\Entity\User;
use App\Enum\MemberRole;
use App\Service\Stages;
use App\Service\TeamFactory;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Loads the mockups' team (dates relative to today). Re-running replaces the demo team. */
#[AsCommand(name: 'app:demo', description: 'Crée l’équipe de démonstration des maquettes')]
final class DemoCommand extends Command
{
    private const TEAM = 'Équipe démo';
    private const DOMAIN = 'missio.test';

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly TeamFactory $factory,
        private readonly UserPasswordHasherInterface $hasher,
        private readonly Stages $stageSets,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('password', null, InputOption::VALUE_REQUIRED, 'Mot de passe des comptes de démo', 'missio-demo');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $password = (string) $input->getOption('password');

        foreach ($this->em->getRepository(Team::class)->findBy(['name' => self::TEAM]) as $old) {
            $this->em->remove($old); // cascades in the database
        }
        // Demo people removed from the team keep their account in a workspace of their own: remove those too.
        $this->em->flush();
        $others = $this->em->createQuery('SELECT DISTINCT IDENTITY(u.team) FROM ' . User::class . ' u WHERE u.email LIKE :d')
            ->setParameter('d', '%@' . self::DOMAIN)->getSingleColumnResult();
        foreach ($others as $teamId) {
            $this->em->remove($this->em->getReference(Team::class, $teamId));
        }
        $this->em->flush();
        $this->em->clear();

        $me = $this->factory->create(self::TEAM, 'Camille Durand', 'camille@' . self::DOMAIN, 'moi', $password);
        $me->setAvatar(3);
        $team = $me->getTeam();

        $people = ['cm' => $me];
        foreach ([
            'lm' => ['Léa Martin', 'lea', 0, false],
            'kb' => ['Karim Benali', 'karim', 1, false],
            'sr' => ['Sofia Rossi', 'sofia', 2, false],
            'tp' => ['Hugo Petit', 'hugo', 3, false],
            'im' => ['Inès Moreau', 'ines', 4, true], // invited, not joined yet
        ] as $key => [$name, $handle, $avatar, $pending]) {
            $user = (new User())->setTeam($team)->setFullName($name)->setHandle($handle)
                ->setEmail($handle . '@' . self::DOMAIN)->setRole(MemberRole::Member)->setAvatar($avatar);
            if ($pending) {
                $this->em->persist(new Invitation($user, $me));
            } else {
                $user->setPassword($this->hasher->hashPassword($user, $password));
            }
            $this->em->persist($user);
            $people[$key] = $user;
        }
        $this->em->flush();

        // Stage sets keyed by project key ('' = tasks without a project).
        $keys = ['todo', 'doing', 'done'];
        $stages = ['' => array_combine($keys, $this->em->getRepository(Stage::class)->findBy(['team' => $team, 'project' => null], ['position' => 'ASC']))];

        $projects = [];
        $sections = [];
        foreach ([
            'p1' => ['Séminaire d’équipe', 'seminaire', '#4B3FE0', ['cm', 'tp', 'kb', 'lm'], ['g1' => 'Logistique', 'g2' => 'Programme']],
            'p2' => ['Accueil nouveaux arrivants', 'accueil', '#0E8F7E', ['cm', 'lm', 'im'], []],
            'p3' => ['Bureaux & logistique', 'bureaux', '#E07B2E', ['kb', 'sr', 'cm'], []],
            'p4' => ['Client Dumont', 'dumont', '#D6457A', ['cm', 'im', 'tp'], []],
        ] as $key => [$name, $tag, $color, $members, $groups]) {
            $project = (new Project())->setTeam($team)->setName($name)->setTag($tag)->setColor($color)->setCreatedBy($me);
            foreach ($members as $m) {
                $project->addMember($people[$m]);
            }
            $this->em->persist($project);
            $projects[$key] = $project;
            $stages[$key] = array_combine($keys, $this->stageSets->createDefaults($team, $project));
            $pos = 0;
            foreach ($groups as $gKey => $gName) {
                $sections[$gKey] = (new Section())->setProject($project)->setName($gName)->setPosition($pos++);
                $this->em->persist($sections[$gKey]);
            }
        }

        $today = new \DateTimeImmutable('today');
        $next = fn (string $day) => $today->modify('next ' . $day);
        $dates = [
            'today' => $today,
            'tomorrow' => $today->modify('+1 day'),
            'monday' => $next('monday'),
            'tuesday' => $next('tuesday'),
            'wednesday' => $next('wednesday'),
            'thursday' => $next('thursday'),
        ];

        $tasks = [];
        foreach ([
            't1' => ['Réserver la salle pour la réunion client', 'p4', null, 'cm', 'today', '10:00', true, 'todo', [['Vérifier les disponibilités', true], ['Prévoir café et eau', false]]],
            't2' => ['Relancer le traiteur pour le séminaire', 'p1', 'g1', 'cm', 'today', '14:30', true, 'doing', []],
            't3' => ['Préparer le kit d’accueil de Julie', 'p2', null, 'lm', 'today', null, false, 'doing', [['Badge d’accès', true], ['Ordinateur configuré', true], ['Livret d’accueil imprimé', false]]],
            't4' => ['Imprimer les supports de présentation', 'p1', 'g1', 'kb', 'today', '16:00', false, 'todo', []],
            't7' => ['Mettre à jour le planning des congés', null, null, 'sr', 'today', null, false, 'todo', []],
            't5' => ['Commander les fournitures de bureau', 'p3', null, 'kb', 'tomorrow', null, false, 'todo', []],
            't6' => ['Vérifier la climatisation de la salle B', 'p3', null, 'kb', 'wednesday', null, false, 'todo', []],
            't8' => ['Créer les badges visiteurs', 'p4', null, 'im', 'tomorrow', null, false, 'todo', []],
            't11' => ['Réserver le transport du groupe', 'p1', 'g1', 'lm', 'monday', null, false, 'todo', []],
            't12' => ['Préparer l’atelier de l’après-midi', 'p1', 'g2', 'tp', 'tuesday', null, false, 'todo', []],
            't14' => ['Prévoir l’animation de clôture', 'p1', 'g2', 'lm', 'thursday', null, false, 'todo', []],
            't9' => ['Envoyer l’ordre du jour aux participants', 'p1', 'g2', 'tp', 'today', null, false, 'done', []],
            't10' => ['Faire signer la charte informatique', 'p2', null, 'cm', 'today', null, false, 'done', []],
            't13' => ['Collecter les questions de l’équipe', 'p1', 'g2', 'cm', 'monday', null, false, 'done', []],
        ] as $key => [$title, $p, $g, $who, $due, $time, $urgent, $stage, $subs]) {
            $task = (new Task())->setTeam($team)->setTitle($title)
                ->setProject($p ? $projects[$p] : null)->setSection($g ? $sections[$g] : null)
                ->setAssignee($people[$who])->setCreatedBy($me)
                ->setDueDate($dates[$due])->setDueTime($time ? new \DateTimeImmutable('1970-01-01 ' . $time) : null)
                ->setUrgent($urgent)->setStage($stages[$p ?? ''][$stage])->setPosition(count($tasks));
            $this->em->persist($task);
            foreach ($subs as $i => [$subTitle, $done]) {
                $this->em->persist((new Subtask())->setTask($task)->setTitle($subTitle)->setDone($done)->setPosition($i));
            }
            $tasks[$key] = $task;
        }

        $comment = (new Comment())->setTask($tasks['t4'])->setAuthor($people['kb'])->setBody('Je passe chez l’imprimeur vers 15 h.');
        $this->em->persist($comment);

        foreach ([
            ['cm', 'project.created', 'a créé le projet et invité 3 collègues', null, '-4 days'],
            ['lm', 'member.joined', 'a rejoint le projet', null, '-1 day -3 hours'],
            ['kb', 'comment.created', 'a commenté « Imprimer les supports de présentation »', 'Je passe chez l’imprimeur vers 15 h.', '-1 day'],
            ['tp', 'task.completed', 'a terminé « Envoyer l’ordre du jour aux participants »', null, '-2 hours'],
        ] as [$who, $type, $text, $quote, $ago]) {
            $this->em->persist((new Activity($projects['p1'], $people[$who], $type, $text, $quote))->setCreatedAt(new \DateTimeImmutable($ago)));
        }

        $this->em->flush();

        $io->success('Équipe de démo créée.');
        $io->text([
            'Connexion : camille@' . self::DOMAIN . ' (admin), ou lea@, karim@, sofia@, hugo@' . self::DOMAIN,
            'Mot de passe : celui passé avec --password (par défaut, voir README).',
            'Inès (ines@' . self::DOMAIN . ') est invitée mais n’a pas encore rejoint.',
        ]);

        return Command::SUCCESS;
    }
}
