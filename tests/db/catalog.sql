BEGIN;
INSERT INTO opsentis.organizations(id,slug,name) VALUES
('10000000-0000-0000-0000-000000000001','tenant-a','A'),
('10000000-0000-0000-0000-000000000002','tenant-b','B');
INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','demo','A'),
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','demo','B');
INSERT INTO opsentis.environments(tenant_id,id,project_id,slug) VALUES
('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','sandbox');
INSERT INTO opsentis.services(tenant_id,project_id,environment_id,slug,name) VALUES
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','api','API');
DO $$
BEGIN
  BEGIN
    INSERT INTO opsentis.environments(tenant_id,project_id,slug) VALUES
    ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','cross');
    RAISE EXCEPTION 'cross-tenant project accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO opsentis.services(tenant_id,project_id,environment_id,slug,name) VALUES
    ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','cross','Cross');
    RAISE EXCEPTION 'cross-tenant environment accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO opsentis.projects(tenant_id,slug,name) VALUES
    ('10000000-0000-0000-0000-000000000001','demo','Duplicate');
    RAISE EXCEPTION 'duplicate project accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='opsentis_api' AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole)) THEN
    RAISE EXCEPTION 'unsafe role';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='opsentis' AND c.relname IN ('organizations','memberships','projects','environments','services') AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity
    AND c.relowner <> (SELECT oid FROM pg_roles WHERE rolname='opsentis_api')) <> 5 THEN
    RAISE EXCEPTION 'RLS or ownership missing';
  END IF;
END $$;
ROLLBACK;
