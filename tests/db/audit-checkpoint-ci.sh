#!/bin/sh
set -eu
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
tenant=10000000-0000-0000-0000-000000000001
sleep 1
cutoff=$(date -u +%Y-%m-%dT%H:%M:%SZ)
db() { docker compose exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
snapshot="SELECT jsonb_build_object('tenant','$tenant','cutoff','$cutoff','count',count(*),'digest',encode(sha256(convert_to(coalesce(string_agg(opsentis.audit_digest(to_jsonb(e)),'' ORDER BY occurred_at,id),''),'UTF8')),'hex')) FROM opsentis.audit_events e WHERE tenant_id='$tenant' AND occurred_at<'$cutoff'::timestamptz"
db -c "$snapshot" > "$tmp/original"
openssl genpkey -algorithm ED25519 -out "$tmp/private" 2>/dev/null
openssl pkey -in "$tmp/private" -pubout -out "$tmp/public" 2>/dev/null
node packages/db/admin/audit-checkpoint.mjs sign "$tmp/private" "$tmp/checkpoint" "$tmp/original"
node packages/db/admin/audit-checkpoint.mjs verify "$tmp/public" "$tmp/checkpoint" "$tmp/original"
db <<SQL > "$tmp/deleted"
BEGIN;
DELETE FROM opsentis.audit_events WHERE tenant_id='$tenant' AND occurred_at<'$cutoff'::timestamptz;
$snapshot;
ROLLBACK;
SQL
if node packages/db/admin/audit-checkpoint.mjs verify "$tmp/public" "$tmp/checkpoint" "$tmp/deleted"; then exit 1; fi
