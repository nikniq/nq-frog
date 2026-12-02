#!/usr/bin/env bash
# Production deploy for nq-frog. Run ON the server, from the app root:
#
#   ./deploy.sh                 # pull + composer (if lock changed) + migrate + caches
#   ./deploy.sh SomeSeeder      # ...and re-run one seeder class
#   ./deploy.sh --seed          # ...and re-run every seeder (confirms first)
#
# The site is in maintenance mode only while migrations run, and is always
# brought back up, even if a step fails. Its local counterpart is cx.sh
# (option 20 runs this over ssh).

set -euo pipefail
cd "$(dirname "$0")"

PHP="${PHP:-php}"

# ---- preflight
[ -f .env ] || { echo "✗ .env missing — copy .env.example and fill it in first."; exit 1; }
grep -qE '^APP_KEY=.+' .env || { echo "✗ APP_KEY empty — run: $PHP artisan key:generate"; exit 1; }
if grep -qE '^DB_CONNECTION=sqlite' .env; then
    DB_FILE=$(grep -E '^DB_DATABASE=' .env | cut -d= -f2- | tr -d '"' || true)
    DB_FILE="${DB_FILE:-database/database.sqlite}"
    [ -f "$DB_FILE" ] || { echo "→ creating $DB_FILE"; touch "$DB_FILE"; }
fi

echo "→ git pull"
BEFORE=$(git rev-parse HEAD)
LOCK_BEFORE=$(git rev-parse HEAD:composer.lock 2>/dev/null || echo none)
git pull --ff-only
LOCK_AFTER=$(git rev-parse HEAD:composer.lock 2>/dev/null || echo none)
echo "  $(git log --oneline -1)"
[ "$BEFORE" = "$(git rev-parse HEAD)" ] && echo "  (no new commits — refreshing anyway)"

if [ "$LOCK_BEFORE" != "$LOCK_AFTER" ] || [ ! -d vendor ]; then
    if command -v composer >/dev/null 2>&1; then
        echo "→ composer install"
        composer install --no-dev --optimize-autoloader --no-interaction
    else
        echo "⚠ dependencies changed but composer is not on PATH — install them manually."
    fi
fi

echo "→ permissions"
mkdir -p storage/framework/{cache/data,sessions,views} storage/logs bootstrap/cache
chmod -R ug+rwX storage bootstrap/cache 2>/dev/null || true

# Maintenance mode only if there is something to migrate.
if $PHP artisan migrate:status 2>/dev/null | grep -qi pending; then
    echo "→ maintenance on (pending migrations)"
    $PHP artisan down --retry=15 >/dev/null
    trap '$PHP artisan up >/dev/null 2>&1; echo "→ maintenance off"' EXIT
fi
echo "→ migrate"
$PHP artisan migrate --force

if [ "${1:-}" = "--seed" ]; then
    read -r -p "Re-run EVERY seeder? Type 'yes' to continue: " confirm
    if [ "$confirm" = "yes" ]; then $PHP artisan db:seed --force; else echo "→ skipped seeding"; fi
elif [ -n "${1:-}" ]; then
    echo "→ db:seed --class=$1"
    $PHP artisan db:seed --class="$1" --force
fi

echo "→ storage link + caches"
$PHP artisan storage:link >/dev/null 2>&1 || true
$PHP artisan optimize:clear >/dev/null
$PHP artisan optimize

# Queued mail (sign-in links) — make long-running workers pick up the new code.
$PHP artisan queue:restart >/dev/null 2>&1 || true

echo "✓ deployed $(git log --oneline -1)"
