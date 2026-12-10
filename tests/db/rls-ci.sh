#!/bin/sh
# Fixtures exclusively in CI's disposable Compose database.
set -eu
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
db <<'SQL'
INSERT INTO opsentis.organizations(id,slug,name) VALUES
('10000000-0000-0000-0000-000000000001','rls-a','A'),
('10000000-0000-0000-0000-000000000002','rls-b','B');
INSERT INTO opsentis.memberships(tenant_id,id,issuer,subject)
SELECT id,'40000000-0000-0000-0000-000000000001','sandbox','same-subject' FROM opsentis.organizations;
INSERT INTO opsentis.projects(tenant_id,id,slug,name)
SELECT id,'20000000-0000-0000-0000-000000000001','same','Same' FROM opsentis.organizations;
INSERT INTO opsentis.environments(tenant_id,id,project_id,slug)
SELECT id,'30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','same' FROM opsentis.organizations;
INSERT INTO opsentis.services(tenant_id,id,project_id,environment_id,slug,name)
SELECT id,'50000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','same','Same' FROM opsentis.organizations;
SQL
# Test compiled production transaction helper with actual credentials and a max=1 pool.
docker compose exec -T \
  -e WORKER_TEST_URL="postgresql://opsentis_worker:$WORKER_DB_PASSWORD@db:5432/opsentis" \
  -e MIGRATION_TEST_URL="postgresql://opsentis_migrator:$MIGRATION_DB_PASSWORD@db:5432/opsentis" \
  api node --test tests/db/rls.integration.mjs
# Verify roles cannot assume one another and runtime does not have ownership privileges.
db <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('opsentis_api','opsentis_worker','opsentis_migrator')
    AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb) <> 3 THEN
    RAISE EXCEPTION 'role privileges invalid';
  END IF;
  IF pg_has_role('opsentis_api','opsentis_migrator','MEMBER') OR pg_has_role('opsentis_worker','opsentis_migrator','MEMBER')
    OR pg_has_role('opsentis_api','opsentis_worker','MEMBER') OR pg_has_role('opsentis_worker','opsentis_api','MEMBER') THEN
    RAISE EXCEPTION 'runtime role escalation';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
    WHERE n.nspname='opsentis' AND c.relname IN ('organizations','memberships','projects','environments','services') AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity
    AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname='opsentis_migrator')) <> 5 THEN
    RAISE EXCEPTION 'catalog ownership or RLS missing';
  END IF;
END $$;
SQL
