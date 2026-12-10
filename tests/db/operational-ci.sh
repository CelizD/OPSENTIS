#!/bin/sh
set -eu
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
db <<'SQL'
-- Existing F02.02 fixtures have matching IDs for both tenants.
INSERT INTO opsentis.checks(tenant_id,id,service_id,slug,kind,interval_seconds,timeout_ms)
SELECT id,'60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','same','http',60,1000 FROM opsentis.organizations;
INSERT INTO opsentis.checks(tenant_id,id,service_id,slug,kind,interval_seconds,timeout_ms)
VALUES ('10000000-0000-0000-0000-000000000002','90000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','b-only','http',60,1000);
INSERT INTO opsentis.integrations(tenant_id,id,provider,external_id)
SELECT id,'61000000-0000-0000-0000-000000000001','github','same' FROM opsentis.organizations;
INSERT INTO opsentis.incidents(tenant_id,id,service_id,title,severity)
SELECT id,'62000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','Same','high' FROM opsentis.organizations;
INSERT INTO opsentis.alerts(tenant_id,id,check_id,incident_id,fingerprint,severity)
SELECT id,'63000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','62000000-0000-0000-0000-000000000001','same','high' FROM opsentis.organizations;
INSERT INTO opsentis.tickets(tenant_id,id,incident_id,subject,priority)
SELECT id,'64000000-0000-0000-0000-000000000001','62000000-0000-0000-0000-000000000001','Same','normal' FROM opsentis.organizations;
INSERT INTO opsentis.audit_events(tenant_id,id,actor_kind,membership_id,action,resource_id,correlation_id)
SELECT id,'65000000-0000-0000-0000-000000000001','member','40000000-0000-0000-0000-000000000001','project.registered','20000000-0000-0000-0000-000000000001',gen_random_uuid() FROM opsentis.organizations;
INSERT INTO opsentis.outbox(tenant_id,id,event_type,resource_id,correlation_id)
SELECT id,'66000000-0000-0000-0000-000000000001','project.registered','20000000-0000-0000-0000-000000000001',gen_random_uuid() FROM opsentis.organizations;
-- Deliberate tied timestamps: cursor must use UUID as a tiebreaker.
INSERT INTO opsentis.check_runs(tenant_id,check_id,occurred_at,finished_at,status,latency_ms)
SELECT o.id,'60000000-0000-0000-0000-000000000001',
  '2026-01-01T00:00:00Z'::timestamptz + (n/4)*interval '1 second',
  '2026-01-01T00:00:01Z'::timestamptz + (n/4)*interval '1 second','up',12
FROM opsentis.organizations o CROSS JOIN generate_series(1,1200) AS n;
ANALYZE opsentis.check_runs;
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='opsentis' AND c.relname IN ('checks','check_runs','alerts','incidents','tickets','integrations','audit_events','outbox')
    AND c.relrowsecurity AND c.relforcerowsecurity AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname='opsentis_migrator')) <> 8 THEN
    RAISE EXCEPTION 'operational parent RLS or ownership missing';
  END IF;
  IF (SELECT count(*) FROM pg_inherits i JOIN pg_class p ON p.oid=i.inhparent JOIN pg_class c ON c.oid=i.inhrelid
    JOIN pg_namespace n ON n.oid=p.relnamespace WHERE n.nspname='opsentis' AND p.relname IN ('check_runs','audit_events')
    AND c.relrowsecurity AND c.relforcerowsecurity
    AND NOT has_table_privilege('opsentis_api',c.oid,'SELECT') AND NOT has_table_privilege('opsentis_worker',c.oid,'SELECT')) <> 8 THEN
    RAISE EXCEPTION 'partition security missing';
  END IF;
END $$;
SQL
docker compose exec -T \
  -e WORKER_TEST_URL="postgresql://opsentis_worker:$WORKER_DB_PASSWORD@db:5432/opsentis" \
  api node --test tests/db/operational.integration.mjs
