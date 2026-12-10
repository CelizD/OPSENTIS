#!/bin/sh
set -eu
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
docker compose exec -T -e WORKER_TEST_URL="postgresql://opsentis_worker:$WORKER_DB_PASSWORD@db:5432/opsentis" api node --test tests/db/transactions.integration.mjs
# Real worker with only A in its trusted sandbox allowlist; B must remain pending.
docker compose stop worker
OUTBOX_TENANT_IDS=10000000-0000-0000-0000-000000000001 docker compose up -d --no-deps --force-recreate worker
i=0
until [ "$(db -Atc "SELECT count(*) FROM opsentis.event_receipts r JOIN opsentis.outbox o ON (r.tenant_id,r.event_id)=(o.tenant_id,o.id) JOIN opsentis.tickets t ON (o.tenant_id,o.resource_id)=(t.tenant_id,t.id) WHERE t.subject='Real worker fixture' AND o.status='published'")" = 1 ]; do
  i=$((i+1)); if [ "$i" -ge 30 ]; then docker compose logs worker; exit 1; fi
  sleep 1
done
db -Atc "SELECT count(*) FROM opsentis.outbox WHERE tenant_id='10000000-0000-0000-0000-000000000002' AND attempts<>0" | grep -x 0
docker compose logs worker | grep '"event":"outbox_consumed"'
docker compose stop worker
docker compose up -d --no-deps --force-recreate worker
