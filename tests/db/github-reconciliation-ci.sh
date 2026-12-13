#!/bin/sh
# ONLY disposable sandbox databases. Explicit fixture binding A, B denied.
set -eu
mode="${1:-synthetic}"
case "$mode" in real|synthetic) ;; *) exit 1;; esac
if [ "$mode" = real ]; then simulated=false; evidence="${2:?evidence required}"; else simulated=true; evidence=$(mktemp); trap 'rm -f "$evidence"' EXIT; node -e 'console.log(JSON.stringify({provider:"github-app",repositoryId:1490676404,scope:"metadata:read",observedAt:new Date().toISOString(),tokenRevoked:true,simulated:true}))' > "$evidence"; fi
a=10000000-0000-0000-0000-000000000001
b=10000000-0000-0000-0000-000000000002
p=81000000-0000-0000-0000-000000000001
e=82000000-0000-0000-0000-000000000001
m=83000000-0000-0000-0000-000000000001
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
role() { docker compose exec -T -e PGPASSWORD="$SYNC_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_sync -d opsentis "$@"; }
run() {
  if [ "${GITHUB_PILOT_SCHEDULED_IMPORT:-0}" = 1 ]; then
    docker compose -f compose.yaml -f compose.github-pilot.yaml run --rm --no-deps -T -e GITHUB_PILOT_MODE="$mode" -e GITHUB_PILOT_TENANT_ID="$1" -e GITHUB_PILOT_BINDING_ID="$m" github-importer node apps/api/dist/github-pilot-scheduled-import.js --once
  else
    docker compose exec -T -e GITHUB_PILOT_MODE="$mode" -e GITHUB_PILOT_TENANT_ID="$1" -e GITHUB_PILOT_BINDING_ID="$m" sync node apps/api/dist/github-pilot-import.js < "$evidence"
  fi
}
for t in "$a" "$b"; do
  enabled=false; if [ "$t" = "$a" ]; then enabled=true; fi
  db -c "INSERT INTO opsentis.organizations(id,slug,name) VALUES ('$t','github-pilot-$t','Synthetic pilot tenant') ON CONFLICT(id) DO NOTHING; INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES ('$t','$p','github-reconciliation','GitHub pilot'); INSERT INTO opsentis.environments(tenant_id,id,project_id,slug) VALUES ('$t','$e','$p','pilot'); INSERT INTO opsentis.github_pilot_bindings(tenant_id,id,project_id,environment_id,repository_id,enabled,simulated) VALUES ('$t','$m','$p','$e',1490676404,$enabled,$simulated);"
done
role -Atc "SELECT count(*) FROM opsentis.github_pilot_bindings" | grep -x 0
role -Atc "BEGIN; SELECT set_config('opsentis.tenant_id','$b',true); SELECT count(*) FROM opsentis.github_pilot_bindings WHERE tenant_id='$a'; ROLLBACK;" | grep -x 0
role -c "BEGIN; SELECT set_config('opsentis.tenant_id','$b',true); UPDATE opsentis.github_pilot_bindings SET observed_at=now(),revision=1 WHERE tenant_id='$a' AND id='$m'; ROLLBACK;" | grep -x "UPDATE 0"
if role -c "BEGIN; SELECT set_config('opsentis.tenant_id','$b',true); UPDATE opsentis.github_pilot_bindings SET enabled=true WHERE id='$m'; COMMIT;"; then exit 1; fi
if run "$b"; then exit 1; fi
run "$a"
run "$a"
db -Atc "SELECT count(*) FROM opsentis.github_pilot_bindings WHERE tenant_id='$a' AND id='$m' AND revision=1 AND observed_at IS NOT NULL AND simulated=$simulated" | grep -x 1
db -Atc "SELECT count(*) FROM opsentis.github_pilot_bindings WHERE tenant_id='$b' AND id='$m' AND revision=0 AND observed_at IS NULL" | grep -x 1
db -Atc "SELECT count(*) FROM opsentis.audit_events WHERE resource_id='$m' AND action='integration.sync_automatic' AND event_result='success'" | grep -x 1
db -c "UPDATE opsentis.github_pilot_bindings SET enabled=false WHERE tenant_id='$a' AND id='$m';"
if run "$a"; then exit 1; fi
db -c "UPDATE opsentis.github_pilot_bindings SET enabled=true WHERE tenant_id='$a' AND id='$m'; UPDATE opsentis.environments SET archived_at=now() WHERE tenant_id='$a' AND id='$e';"
if run "$a"; then exit 1; fi
echo "GitHub $mode reconciliation: one authorized snapshot, duplicate ignored, other tenant and disabled binding refused"
