#!/usr/bin/env bash
# Wipes the public demo and loads the made-up store again. Run it every night from cron
# (see docs/DEPLOY.md) and once when the demo is set up.
#   ./deploy/demo-reset.sh            -> wipe and load
#   ./deploy/demo-reset.sh --build    -> same, rebuilding the image first (after an update)
# It only touches the demo (docker-compose.demo.yml): the real system is never involved.
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE="docker compose -f docker-compose.demo.yml"
BUILD=""

if [ "${1:-}" = "--build" ]; then
    BUILD="--build"
fi

# the database has to be running to be wiped; the API stops so nothing writes in the middle
$COMPOSE up -d demo-postgres
$COMPOSE stop demo-api

until $COMPOSE exec -T demo-postgres pg_isready -U stockflow -d stockflow > /dev/null 2>&1; do
    sleep 1
done

# dropping the schema deletes every table and every row; the API recreates the tables on start
$COMPOSE exec -T demo-postgres psql -U stockflow -d stockflow -v ON_ERROR_STOP=1 \
    -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# photos that visitors may have sent
$COMPOSE run --rm --no-deps demo-api sh -c 'rm -rf /app/uploads/* /app/uploads/.[!.]* 2>/dev/null; true'

$COMPOSE up -d $BUILD demo-api

# wait until the API answers (it runs the migrations first)
for attempt in $(seq 1 60); do
    if $COMPOSE exec -T demo-api python -c \
        "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/demo/', timeout=3)" \
        > /dev/null 2>&1; then
        break
    fi

    if [ "$attempt" -eq 60 ]; then
        echo "The demo API did not start. See: $COMPOSE logs demo-api" >&2
        exit 1
    fi

    sleep 2
done

$COMPOSE exec -T demo-api python -m app.seed_demo

echo "Demo reset at $(date '+%Y-%m-%d %H:%M')"
