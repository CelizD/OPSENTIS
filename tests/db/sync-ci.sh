#!/bin/sh
# Isolated synthetic tenants in CI only: no external provider credentials.
set -eu
a=10000000-0000-0000-0000-000000000001
b=10000000-0000-0000-0000-000000000002
p=71000000-0000-0000-0000-000000000001
e=72000000-0000-0000-0000-000000000001
m=73000000-0000-0000-0000-000000000001
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
syncdb() { docker compose exec -T -e PGPASSWORD="$SYNC_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_sync -d opsentis "$@"; }
run() { docker compose run --rm --no-deps -e SYNC_TENANT_IDS="$1" sync node apps/api/dist/sync-runner.js --once; }
for t in "$a" "$b"; do
  db -c "INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES ('$t','$p','scheduled-sync-ci','Synthetic sync'); INSERT INTO opsentis.environments(tenant_id,id,project_id,slug) VALUES ('$t','$e','$p','scheduled'); INSERT INTO opsentis.integration_onboarding(tenant_id,id,project_id,environment_id,adapter,state,auto_sync) VALUES ('$t','$m','$p','$e','sandbox','tested',true);"
done
syncdb -Atc "SELECT count(*) FROM opsentis.integration_sync" | grep -x 0
syncdb -Atc "BEGIN; SELECT set_config('opsentis.tenant_id','$a',true); SELECT count(id) FROM opsentis.integration_onboarding WHERE tenant_id='$b'; ROLLBACK;" | grep -x 0
if syncdb -c "BEGIN; SELECT set_config('opsentis.tenant_id','$a',true); UPDATE opsentis.integration_onboarding SET auto_sync=false WHERE id='$m'; COMMIT;"; then exit 1; fi
if syncdb -c "SELECT * FROM opsentis.memberships"; then exit 1; fi
if syncdb -c "BEGIN; SELECT set_config('opsentis.tenant_id','$a',true); INSERT INTO opsentis.integration_sync(tenant_id,mapping_id,mapping_version) VALUES ('$b','$m',1); COMMIT;"; then exit 1; fi
run "$a"
db -Atc "SELECT count(*) FROM opsentis.integration_snapshots WHERE tenant_id='$a' AND mapping_id='$m'" | grep -x 2
db -Atc "SELECT count(*) FROM opsentis.integration_sync WHERE tenant_id='$b' AND mapping_id='$m'" | grep -x 0
run "$a,$b"
db -Atc "SELECT count(*) FROM opsentis.integration_sync WHERE mapping_id='$m' AND revision=2 AND completed_generation=1 AND cursor IS NULL AND last_attempt IS NOT NULL" | grep -x 2
db -Atc "SELECT count(*) FROM opsentis.audit_events WHERE resource_id='$m' AND action='integration.sync_automatic' AND event_result='success'" | grep -x 2
# Force due, then race two workers. Per-tenant lock and due recheck avoid double publish.
db -c "UPDATE opsentis.integration_sync SET last_attempt=now()-interval '2 minutes' WHERE tenant_id='$a' AND mapping_id='$m';"
run "$a" & first=$!
run "$a" & second=$!
wait "$first"
wait "$second"
db -Atc "SELECT revision FROM opsentis.integration_sync WHERE tenant_id='$a' AND mapping_id='$m'" | grep -x 4
db -Atc "SELECT count(*) FROM opsentis.integration_snapshots WHERE tenant_id='$a' AND mapping_id='$m'" | grep -x 2
# Revoked and archived mappings must not advance even when overdue.
db -c "UPDATE opsentis.integration_onboarding SET state='revoked',auto_sync=false,version=2 WHERE tenant_id='$a' AND id='$m'; UPDATE opsentis.environments SET archived_at=now() WHERE tenant_id='$b' AND id='$e'; UPDATE opsentis.integration_sync SET last_attempt=now()-interval '2 minutes' WHERE mapping_id='$m';"
run "$a,$b"
db -Atc "SELECT count(*) FROM opsentis.integration_sync WHERE mapping_id='$m' AND (tenant_id='$a' AND revision=4 OR tenant_id='$b' AND revision=2)" | grep -x 2
db -Atc "SELECT count(*) FROM opsentis.integration_sync WHERE mapping_id='$m' AND mapping_version=2" | grep -x 0
# Inspect actual network attachment: only an internal Compose network.
container=$(docker compose ps -q sync)
test -n "$container"
network=$(docker inspect -f '{{range $name,$v := .NetworkSettings.Networks}}{{$name}}{{end}}' "$container")
test "$(docker network inspect -f '{{.Internal}}' "$network")" = true
test "$(docker inspect -f '{{len .NetworkSettings.Networks}}' "$container")" = 1
echo 'F04 scheduled synthetic multi-tenant sync, isolation, concurrency and network configuration PASS'
