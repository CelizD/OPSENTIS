#!/bin/sh
# Destructive ONLY to fixtures inside the isolated CI compose database.
set -eu
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
# Baseline F01 persistence must survive migrations.
db -c 'CREATE TABLE sandbox_persistence(id integer PRIMARY KEY); INSERT INTO sandbox_persistence VALUES (1);'
# Apply version 001 first, then upgrade to version 002.
docker compose exec -T db mkdir -p /tmp/f02/migrations
docker compose cp packages/db/migrate.sh db:/tmp/f02/migrate.sh
docker compose cp packages/db/migrations/001_catalog.sql db:/tmp/f02/migrations/001_catalog.sql
docker compose exec -T -e PGUSER=opsentis -e PGDATABASE=opsentis db sh /tmp/f02/migrate.sh
db -Atc "SELECT count(*) FROM opsentis_migrations.applied" | grep -x 1
docker compose cp packages/db/migrations/002_services.sql db:/tmp/f02/migrations/002_services.sql
docker compose exec -T -e PGUSER=opsentis -e PGDATABASE=opsentis db sh /tmp/f02/migrate.sh
docker compose run --rm migrate
db -Atc "SELECT count(*) FROM opsentis_migrations.applied" | grep -x 2
db -Atc "SELECT count(*) FROM sandbox_persistence WHERE id=1" | grep -x 1
db < tests/db/catalog.sql
# Real LOGIN, not SET ROLE. API is not a DDL owner or superuser.
docker compose exec -T -e PGPASSWORD="$API_DB_PASSWORD" db psql -X -h 127.0.0.1 -U opsentis_api -d opsentis -Atc "SELECT current_user" | grep -x opsentis_api
if docker compose exec -T -e PGPASSWORD="$API_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_api -d opsentis -c "SELECT * FROM opsentis.projects"; then
  echo "API must not access catalog before F02.02" >&2; exit 1
fi
# Check checksum drift fails without mutating the ledger.
docker compose exec -T db sh -c 'echo "-- tampered" >> /tmp/f02/migrations/001_catalog.sql'
if docker compose exec -T -e PGUSER=opsentis -e PGDATABASE=opsentis db sh /tmp/f02/migrate.sh; then
  echo "Migration drift was accepted" >&2; exit 1
fi
db -Atc "SELECT count(*) FROM opsentis_migrations.applied" | grep -x 2
