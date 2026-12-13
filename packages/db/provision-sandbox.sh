#!/bin/sh
# Bootstrap legacy F02.01 schema and provision separate sandbox logins.
set -eu
cd "$(dirname "$0")"
: "${API_DB_PASSWORD:?require sandbox API password}"
: "${WORKER_DB_PASSWORD:?require sandbox worker password}"
: "${MIGRATION_DB_PASSWORD:?require sandbox migration password}"
: "${SYNC_DB_PASSWORD:?require sandbox sync password}"
for password in "$API_DB_PASSWORD" "$WORKER_DB_PASSWORD" "$MIGRATION_DB_PASSWORD" "$SYNC_DB_PASSWORD"; do
  case "$password" in *[!a-zA-Z0-9]*) echo "Use alphanumeric sandbox passwords" >&2; exit 1;; esac
  test "${#password}" -ge 16
  test "$password" != "$PGPASSWORD"
done
test "$API_DB_PASSWORD" != "$WORKER_DB_PASSWORD"
test "$API_DB_PASSWORD" != "$MIGRATION_DB_PASSWORD"
test "$WORKER_DB_PASSWORD" != "$MIGRATION_DB_PASSWORD"
test "$SYNC_DB_PASSWORD" != "$API_DB_PASSWORD"
test "$SYNC_DB_PASSWORD" != "$WORKER_DB_PASSWORD"
test "$SYNC_DB_PASSWORD" != "$MIGRATION_DB_PASSWORD"
# 001/002 are immutable and historically require administrative role creation.
sh migrate.sh 002
psql -X -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(6842201);
SELECT 'CREATE ROLE opsentis_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='opsentis_worker') \gexec
SELECT 'CREATE ROLE opsentis_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='opsentis_migrator') \gexec
SELECT 'CREATE ROLE opsentis_sync LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='opsentis_sync') \gexec
ALTER ROLE opsentis_sync NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
\getenv sync_password SYNC_DB_PASSWORD
ALTER ROLE opsentis_sync PASSWORD :'sync_password';
ALTER ROLE opsentis_api NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
ALTER ROLE opsentis_worker NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
ALTER ROLE opsentis_migrator NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
\getenv api_password API_DB_PASSWORD
\getenv worker_password WORKER_DB_PASSWORD
\getenv migration_password MIGRATION_DB_PASSWORD
ALTER ROLE opsentis_api PASSWORD :'api_password';
ALTER ROLE opsentis_worker PASSWORD :'worker_password';
ALTER ROLE opsentis_migrator PASSWORD :'migration_password';
-- Owner of application DDL/ledger, not database owner or superuser.
SELECT format('GRANT CREATE ON DATABASE %I TO opsentis_migrator', current_database()) \gexec
ALTER SCHEMA opsentis OWNER TO opsentis_migrator;
ALTER SCHEMA opsentis_migrations OWNER TO opsentis_migrator;
ALTER TABLE opsentis_migrations.applied OWNER TO opsentis_migrator;
ALTER TABLE opsentis.organizations OWNER TO opsentis_migrator;
ALTER TABLE opsentis.memberships OWNER TO opsentis_migrator;
ALTER TABLE opsentis.projects OWNER TO opsentis_migrator;
ALTER TABLE opsentis.environments OWNER TO opsentis_migrator;
ALTER TABLE opsentis.services OWNER TO opsentis_migrator;
COMMIT;
SQL
