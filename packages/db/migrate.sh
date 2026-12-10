#!/bin/sh
# Run with the dedicated migration owner; administrator only for legacy bootstrap.
set -eu
umask 077
script=$(mktemp)
trap 'rm -f "$script"' EXIT HUP INT TERM
cd "$(dirname "$0")"
# A single psql session and transaction: the advisory lock serializes migration
# runners; ledger writes and DDL are committed together.
{
  cat <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(6842201);
CREATE SCHEMA IF NOT EXISTS opsentis_migrations;
REVOKE ALL ON SCHEMA opsentis_migrations FROM PUBLIC;
CREATE TABLE IF NOT EXISTS opsentis_migrations.applied (
  filename text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL
  for file in migrations/[0-9][0-9][0-9]_*.sql; do
    name=${file##*/}
    number=${name%%_*}
    if [ "$number" -gt "${1:-999}" ]; then continue; fi
    case "$name" in *[!a-zA-Z0-9_.-]*) exit 1;; esac
    checksum=$(sha256sum "$file" | cut -d ' ' -f 1)
    printf "SELECT EXISTS (SELECT 1 FROM opsentis_migrations.applied WHERE filename = '%s') AS applied, EXISTS (SELECT 1 FROM opsentis_migrations.applied WHERE filename = '%s' AND checksum <> '%s') AS changed %s\n" "$name" "$name" "$checksum" '\gset'
    cat <<'PSQL'
\if :changed
DO $$ BEGIN RAISE EXCEPTION 'Migration checksum mismatch'; END $$;
\endif
\if :applied
\else
PSQL
    cat "$file"
    printf "\nINSERT INTO opsentis_migrations.applied(filename, checksum) VALUES ('%s', '%s');\n" "$name" "$checksum"
    printf '%s\n' '\endif'
  done
  cat <<'SQL'
COMMIT;
SQL
} > "$script"
psql -X -v ON_ERROR_STOP=1 -f "$script"
