#!/bin/sh
set -eu
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
a=10000000-0000-0000-0000-000000000001
b=10000000-0000-0000-0000-000000000002
life() { docker compose exec -T -e LIFECYCLE_MAINTENANCE=confirmed -e LIFECYCLE_DATABASE_URL="postgresql://opsentis:$POSTGRES_PASSWORD@db:5432/opsentis" api node packages/db/admin/lifecycle.mjs "$@"; }
# Test backup before erasure, using isolated restore target, only synthetic data.
export BACKUP_KEY_HEX=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')
docker compose exec -T db pg_dump -U opsentis -Fc opsentis > "$tmp/plain"
node packages/db/admin/backup.mjs encrypt "$tmp/plain" "$tmp/encrypted"
rm "$tmp/plain"
node packages/db/admin/backup.mjs decrypt "$tmp/encrypted" "$tmp/restored"
cp "$tmp/encrypted" "$tmp/tampered"
node -e 'const fs=require("fs");const p=process.argv[1];const b=fs.readFileSync(p);b[b.length-1]^=1;fs.writeFileSync(p,b)' "$tmp/tampered"
if node packages/db/admin/backup.mjs decrypt "$tmp/tampered" "$tmp/bad"; then exit 1; fi
test ! -e "$tmp/bad"
docker compose exec -T db createdb -U opsentis opsentis_restore_ci
docker compose exec -T db pg_restore -U opsentis -d opsentis_restore_ci --exit-on-error < "$tmp/restored"
docker compose exec -T db psql -U opsentis -d opsentis_restore_ci -Atc "SELECT count(*) FROM opsentis.organizations" | grep -x 2
docker compose exec -T db psql -U opsentis -d opsentis_restore_ci -Atc "SELECT count(*) FROM opsentis_migrations.applied" | grep -x 12
# Test failed migration transaction: DDL and ledger must roll back.
docker compose exec -T db sh -c 'mkdir -p /tmp/failure/migrations'
docker compose cp packages/db/migrate.sh db:/tmp/failure/migrate.sh
docker compose exec -T db sh -c 'printf "CREATE TABLE opsentis.failure_probe(id int); SELECT 1/0;\n" > /tmp/failure/migrations/007_failure.sql'
if docker compose exec -T -e PGUSER=opsentis -e PGDATABASE=opsentis db sh /tmp/failure/migrate.sh; then exit 1; fi
db -Atc "SELECT to_regclass('opsentis.failure_probe') IS NULL AND NOT EXISTS(SELECT 1 FROM opsentis_migrations.applied WHERE filename='007_failure.sql')" | grep -x t
# Maintenance fixtures only.
db -c "INSERT INTO opsentis.retention_policies(tenant_id,legal_hold) VALUES ('$a',true)"
if life erase "$a" "ERASE:$a"; then exit 1; fi
if life retain "$a"; then exit 1; fi
db -c "UPDATE opsentis.retention_policies SET legal_hold=false WHERE tenant_id='$a'"
life export "$a" | node -e 'let s="";process.stdin.on("data",x=>s+=x).on("end",()=>{const d=JSON.parse(s);if(d.tenant!==process.argv[1]||s.includes(process.argv[2])||s.includes("subject"))process.exit(1)})' "$a" "$b"
if life erase "$a" wrong; then exit 1; fi
db -c "INSERT INTO opsentis.audit_events(tenant_id,occurred_at,actor_kind,action,resource_id,correlation_id) VALUES ('$a',now()-interval '400 days','system','retention.fixture',gen_random_uuid(),gen_random_uuid())"
life retain "$a"
db -Atc "SELECT count(*) FROM opsentis.audit_events WHERE tenant_id='$a' AND action='retention.fixture'" | grep -x 0
db -Atc "SELECT count(*) FROM opsentis.check_runs WHERE tenant_id='$a'" | grep -x 1
db -Atc "SELECT count(*) FROM opsentis.check_runs WHERE tenant_id='$b'" | grep -x 1200
life erase "$a" "ERASE:$a"
db -Atc "SELECT count(*) FROM opsentis.organizations WHERE id='$a'" | grep -x 0
db -Atc "SELECT count(*) FROM opsentis.organizations WHERE id='$b'" | grep -x 1
db -Atc "SELECT count(*) FROM opsentis.lifecycle_tombstones WHERE tenant_id='$a'" | grep -x 1
echo 'F02.05 encrypted restore, failed migration rollback, hold, retention and tenant erasure PASS'
