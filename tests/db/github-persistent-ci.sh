#!/bin/sh
# Only the disposable CI Compose database. Synthetic observation and placeholder file.
set -eu
fake=$(mktemp)
chmod 600 "$fake"
export OPSENTIS_GITHUB_PRIVATE_KEY_FILE="$fake"
export GITHUB_PILOT_TENANT_ID=10000000-0000-0000-0000-000000000001
export GITHUB_PILOT_BINDING_ID=93000000-0000-0000-0000-000000000001
export GITHUB_PILOT_MODE=synthetic
p=91000000-0000-0000-0000-000000000001
e=92000000-0000-0000-0000-000000000001
compose() { docker compose -f compose.yaml -f compose.github-pilot.yaml "$@"; }
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
trap 'compose rm -sf github-egress >/dev/null 2>&1 || true; rm -f "$fake"' EXIT
# Validate the same optional cloud overlay without contacting GitHub.
docker compose -f compose.yaml -f compose.github-pilot.yaml -f compose.f04-cloud.yaml config --quiet
# Build the opt-in observer/importer, but do not start the credential-bearing observer.
compose build github-egress github-observer github-importer
compose up -d --wait --no-deps github-egress
# Request to forbidden host must fail at the proxy before DNS or any outside connection.
compose run --rm --no-deps github-observer node --use-env-proxy -e 'fetch("https://not-authorized.invalid",{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(1),()=>process.exit(0))'
compose logs github-egress | grep '"event":"denied"'
# Network configuration is enforced by actual Compose networks.
c=$(compose ps -q github-egress)
test "$(docker inspect -f '{{len .NetworkSettings.Networks}}' "$c")" = 2
# Single internal observer network, no published ports.
observer=$(compose run -d --no-deps github-observer node -e 'setInterval(()=>{},10000)')
trap 'docker rm -f "$observer" >/dev/null 2>&1 || true; compose rm -sf github-egress >/dev/null 2>&1 || true; rm -f "$fake"' EXIT
test "$(docker inspect -f '{{len .NetworkSettings.Networks}}' "$observer")" = 1
network=$(docker inspect -f '{{range $name,$v := .NetworkSettings.Networks}}{{$name}}{{end}}' "$observer")
test "$(docker network inspect -f '{{.Internal}}' "$network")" = true
docker rm -f "$observer"
# Distinct synthetic binding. Persist a publication, restart DB and re-import.
db -c "INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES ('$GITHUB_PILOT_TENANT_ID','$p','github-persistent-ci','Synthetic persistence'); INSERT INTO opsentis.environments(tenant_id,id,project_id,slug) VALUES ('$GITHUB_PILOT_TENANT_ID','$e','$p','persistent'); INSERT INTO opsentis.github_pilot_bindings(tenant_id,id,project_id,environment_id,repository_id,enabled,simulated) VALUES ('$GITHUB_PILOT_TENANT_ID','$GITHUB_PILOT_BINDING_ID','$p','$e',1490676404,true,true);"
compose run --rm --no-deps github-observer node -e 'require("node:fs").writeFileSync("/app/var/github-pilot/latest.json",JSON.stringify({provider:"github-app",repositoryId:1490676404,scope:"metadata:read",observedAt:new Date().toISOString(),tokenRevoked:true,simulated:true}),{mode:0o600})'
compose run --rm --no-deps github-importer node apps/api/dist/github-pilot-scheduled-import.js --once
# Quiesce DB clients before deliberately interrupting the shared CI database.
docker compose stop api worker sync
docker compose restart db
docker compose up -d --wait db
compose run --rm --no-deps github-importer node apps/api/dist/github-pilot-scheduled-import.js --once
db -Atc "SELECT revision FROM opsentis.github_pilot_bindings WHERE tenant_id='$GITHUB_PILOT_TENANT_ID' AND id='$GITHUB_PILOT_BINDING_ID' AND observed_at IS NOT NULL AND simulated" | grep -x 1
db -Atc "SELECT count(*) FROM opsentis.audit_events WHERE resource_id='$GITHUB_PILOT_BINDING_ID' AND action='integration.sync_automatic'" | grep -x 1
# Restore all clients and wait for the API readiness check before subsequent smoke gates.
docker compose up -d --wait api worker sync
curl --fail --silent --show-error http://127.0.0.1:3001/health/ready
echo "Synthetic persistent reconciliation, restart idempotency and egress denial PASS"
