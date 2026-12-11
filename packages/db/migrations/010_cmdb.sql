-- CMDB metadata and tenant-scoped dependency graph.
ALTER TABLE opsentis.projects ADD COLUMN owner_id uuid, ADD COLUMN labels text[] NOT NULL DEFAULT '{}', ADD COLUMN archived_at timestamptz, ADD FOREIGN KEY (tenant_id, owner_id) REFERENCES opsentis.memberships(tenant_id,id);
ALTER TABLE opsentis.environments ADD COLUMN owner_id uuid, ADD COLUMN labels text[] NOT NULL DEFAULT '{}', ADD COLUMN archived_at timestamptz, ADD FOREIGN KEY (tenant_id, owner_id) REFERENCES opsentis.memberships(tenant_id,id);
ALTER TABLE opsentis.services ADD COLUMN owner_id uuid, ADD COLUMN labels text[] NOT NULL DEFAULT '{}', ADD COLUMN archived_at timestamptz, ADD FOREIGN KEY (tenant_id, owner_id) REFERENCES opsentis.memberships(tenant_id,id), ADD UNIQUE (tenant_id,project_id,id);
CREATE TABLE opsentis.service_dependencies (
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  source_id uuid NOT NULL,
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,project_id,source_id,target_id),
  CHECK (source_id <> target_id),
  FOREIGN KEY (tenant_id,project_id,source_id) REFERENCES opsentis.services(tenant_id,project_id,id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id,project_id,target_id) REFERENCES opsentis.services(tenant_id,project_id,id) ON DELETE CASCADE
);
ALTER TABLE opsentis.service_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.service_dependencies FORCE ROW LEVEL SECURITY;
CREATE POLICY dependencies_api ON opsentis.service_dependencies FOR ALL TO opsentis_api
USING (tenant_id = opsentis.current_tenant()) WITH CHECK (tenant_id = opsentis.current_tenant());
CREATE POLICY dependencies_worker ON opsentis.service_dependencies FOR SELECT TO opsentis_worker
USING (tenant_id = opsentis.current_tenant());
GRANT SELECT, INSERT, DELETE ON opsentis.service_dependencies TO opsentis_api;
GRANT SELECT ON opsentis.service_dependencies TO opsentis_worker;
CREATE FUNCTION opsentis.prevent_dependency_cycle() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  -- Serialize graph writes by project; use READ COMMITTED transactions.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || NEW.project_id::text,0));
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'dependency writes require read committed' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    WITH RECURSIVE reachable(id) AS (
      SELECT NEW.target_id
      UNION
      SELECT d.target_id FROM opsentis.service_dependencies d JOIN reachable r ON d.source_id = r.id
      WHERE d.tenant_id = NEW.tenant_id AND d.project_id = NEW.project_id
    )
    SELECT 1 FROM reachable WHERE id = NEW.source_id
  ) THEN
    RAISE EXCEPTION 'cyclic dependency' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION opsentis.prevent_dependency_cycle() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION opsentis.prevent_dependency_cycle() TO opsentis_api;
CREATE TRIGGER dependency_acyclic BEFORE INSERT ON opsentis.service_dependencies
FOR EACH ROW EXECUTE FUNCTION opsentis.prevent_dependency_cycle();
