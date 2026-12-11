#!/bin/sh
set -eu
# Existing CI image only; never deploy or contact an actual provider.
image=$(docker compose images -q api)
test -n "$image"
docker run --rm --network none --entrypoint node "$image" --test tests/db/pilot-egress.mjs
# The mapping/snapshot tables are not exposed to workers, even with tenant context.
for table in integration_onboarding integration_sync integration_snapshots; do
  if docker compose exec -T -e PGPASSWORD="$WORKER_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_worker -d opsentis -c "BEGIN; SELECT set_config('opsentis.tenant_id','10000000-0000-0000-0000-000000000001',true); SELECT * FROM opsentis.$table; ROLLBACK;"; then
    echo "Unexpected worker permission" >&2; exit 1
  fi
  docker compose exec -T -e PGPASSWORD="$API_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_api -d opsentis -Atc "SELECT count(*) FROM opsentis.$table" | grep -x 0
done
