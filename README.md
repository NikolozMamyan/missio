# Missio

Organisateur de tâches collaboratif.

| Dossier     | Contenu                                                       |
|-------------|---------------------------------------------------------------|
| `api/`      | Symfony 7.4 + API Platform 5 (PHP 8.3), MySQL 8 (Laragon)     |
| `web/`      | React 19 + TypeScript (Vite), TanStack Query                  |
| `maquette/` | Maquettes HTML/CSS/JS validées (référence visuelle)           |

## Démarrer en local

1. Lancer MySQL depuis Laragon (connexion dans `api/.env` : `root` sans mot de passe, base `missio`).
   Pour d'autres identifiants, créer `api/.env.local`.
2. API :
   ```bash
   cd api
   composer install
   php bin/console doctrine:database:create --if-not-exists
   php bin/console doctrine:migrations:migrate -n
   php bin/console app:demo          # équipe de démo des maquettes (optionnel)
   symfony server:start --no-tls -d  # http://127.0.0.1:8000/api
   ```
   Utiliser `symfony server:start` plutôt que `php -S` : il traite plusieurs requêtes en parallèle
   et charge `api/php.ini` (OPcache activé pour ce projet).
3. Front :
   ```bash
   cd web
   npm install
   npm run dev                       # http://localhost:5173 (proxy /api → :8000)
   ```

## Comptes de démo (`app:demo`)

`camille@missio.test` (admin), `lea@`, `karim@`, `sofia@`, `hugo@missio.test`, mot de passe `missio-demo`
(modifiable : `php bin/console app:demo --password=...`). Inès est invitée et n'a pas encore rejoint.
Relancer `app:demo` recrée l'équipe de démo à zéro.

Sans démo : « Créer un espace » sur l'écran de connexion crée une équipe dont tu es admin.

## Fonctionnement

- **Authentification** : cookie de session (`/api/auth/login|logout|me|register`), même origine que le front.
- **Équipes** : chaque donnée appartient à une équipe ; l'API ne renvoie que celles de l'utilisateur connecté
  (`src/Doctrine/TeamScopeExtension.php`). Rôles : admin > membre > invité (lecture + commentaires sur ses projets).
- **Projets privés** : un projet (ses tâches, étapes, sections, commentaires, activité) n'est visible que par ses membres,
  admins compris (le rôle admin sert à gérer l'équipe, pas à tout voir). Une tâche sans projet n'est visible que par son
  créateur et la personne à qui elle est confiée. Tout membre crée ses projets ; « Membres » sur un projet permet d'y ajouter quelqu'un (membres du projet),
  de le retirer (admin ou créateur) ou de le quitter (`/api/projects/{id}/members/{userId}`, PUT / DELETE).
  Confier une tâche d'un projet à quelqu'un l'ajoute au projet. Règles communes : `src/Service/Access.php`.
- **Chacun son espace** : chaque compte a son propre espace, qu'il soit créé via « Créer un compte » ou par invitation.
  Inviter quelqu'un ne le fait jamais entrer dans son équipe : il rejoint seulement les projets choisis. On voit les
  personnes avec qui on partage un projet, celles qu'on a invitées et celle qui nous a invités. Une tâche sans projet
  reste dans son espace : pour la confier à quelqu'un, il faut un projet partagé.
- **Retirer un contact** (`DELETE /api/team/members/{id}`) ne supprime jamais un compte : la personne quitte les projets
  de mon espace et leurs tâches ne lui sont plus attribuées. Une invitation pas encore acceptée est annulée ; si
  l'invité n'a plus aucun projet, son compte en attente est supprimé.
- **Migration** : `php bin/console app:split-teams [--dry-run]` (à lancer une fois) donne leur propre espace aux
  personnes que les anciennes invitations avaient mises dans l'équipe de l'invitant.
- **Invitations** : un membre invité existe tout de suite (assignable par @pseudo) et reçoit un lien
  `/invitation/{token}` pour choisir son mot de passe. L'e-mail passe par Symfony Mailer : `MAILER_DSN=null://null`
  par défaut, donc **le lien est affiché à l'auteur de l'invitation** pour qu'il le partage. Configurer `MAILER_DSN`
  dans `api/.env.local` pour l'envoi réel.
- **Activité** : écrite par le serveur (création, fin de tâche, commentaire, invitation…), `src/State/AppPersistProcessor.php`.
- **Synchronisation** : le front rafraîchit les données toutes les 20 s et au retour sur l'onglet.
- **Notifications e-mail** (`src/Service/Notifier.php`) : une `@mention` dans un commentaire, une tâche confiée
  (création ou changement d'assignation) et un commentaire sur une tâche qui t'est attribuée envoient un e-mail,
  après la réponse HTTP. Chacun peut les couper depuis son profil. Rien ne part avec `MAILER_DSN=null://null`.
- **Récap du matin** : `php bin/console app:digest` envoie à chacun ses tâches en retard ou du jour
  (`--dry-run` pour voir les destinataires). Sur o2switch, cPanel → Tâches Cron, chaque jour à 7 h :
  `cd ~/missio.optiwebsolutions.fr && APP_ENV=prod php bin/console app:digest -q`.
- **PWA** : installable (manifest, icônes dans `web/public/icons/`, service worker `web/public/sw.js`, actif seulement
  en build de production). Le bouton « Installer l'application » apparaît dans le menu du compte / le profil.
  Les liens des e-mails (`/?tache=42`) ouvrent directement la tâche.
