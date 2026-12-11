#!/usr/bin/env bash
# Deploys Missio to o2switch: builds the front, uploads one archive over SSH and installs it
# in ~/missio.optiwebsolutions.fr only (keeps .env.local, var/ sessions, public/.well-known, public/cgi-bin).
#
# Usage (Git Bash, from this folder):  ./deploy.sh
# First deploy: ~/missio.optiwebsolutions.fr/.env.local must exist on the server (see README).
set -euo pipefail

HOST="${DEPLOY_HOST:-o2switch-lnstrade}"     # SSH alias from ~/.ssh/config
REMOTE_DIR="missio.optiwebsolutions.fr"      # relative to the remote home
ROOT="$(cd "$(dirname "$0")" && pwd)"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT

echo "→ Build du front"
(cd "$ROOT/web" && { [ -d node_modules/.bin ] || npm ci --no-audit --no-fund >/dev/null; } && npm run build >/dev/null)

echo "→ Préparation de l'archive"
mkdir -p "$BUILD/app"
(cd "$ROOT/api" && tar -cf - --exclude=./vendor --exclude=./var --exclude=./.env.local --exclude='./.env.*.local' \
  --exclude=./php.ini --exclude=./public/bundles .) | (cd "$BUILD/app" && tar -xf -)
cp -r "$ROOT/web/dist/." "$BUILD/app/public/"
tar -czf "$BUILD/missio.tgz" -C "$BUILD/app" .

echo "→ Envoi"
scp -q "$BUILD/missio.tgz" "$HOST:$REMOTE_DIR/.deploy.tgz"

echo "→ Installation sur le serveur"
ssh "$HOST" "REMOTE_DIR='$REMOTE_DIR' bash -s" <<'REMOTE'
set -euo pipefail
cd ~/"$REMOTE_DIR"
test -f .env.local || { echo "Manque $REMOTE_DIR/.env.local (voir README)"; exit 1; }
# Replace previous release files, but never .env.local, var/ or the hosting folders.
find . -mindepth 1 -maxdepth 1 ! -name .env.local ! -name var ! -name public ! -name .deploy.tgz -exec rm -rf {} +
find public -mindepth 1 -maxdepth 1 ! -name .well-known ! -name cgi-bin -exec rm -rf {} +
tar -xzf .deploy.tgz && rm .deploy.tgz
export APP_ENV=prod
composer install --no-dev --optimize-autoloader --no-interaction --no-progress -q
php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration -q
php bin/console cache:clear -q
php bin/console assets:install public -q
echo "Déployé : $(date '+%d/%m/%Y %H:%M')"
REMOTE
