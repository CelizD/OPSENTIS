#!/bin/sh
set -eu
cd "$(dirname "$0")"
: "${API_DB_PASSWORD:?require separate sandbox API password}"
case "$API_DB_PASSWORD" in *[!a-zA-Z0-9]*) echo "Use an alphanumeric sandbox API password" >&2; exit 1;; esac
test "${#API_DB_PASSWORD}" -ge 16
test "$API_DB_PASSWORD" != "$PGPASSWORD"
sh migrate.sh
psql -X -v ON_ERROR_STOP=1 <<'SQL'
\getenv api_password API_DB_PASSWORD
ALTER ROLE opsentis_api PASSWORD :'api_password';
SQL
