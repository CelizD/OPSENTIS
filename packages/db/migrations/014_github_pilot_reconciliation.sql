-- An explicit administrative binding for the single authorized GitHub pilot.
-- The runtime can reconcile metadata, never create/enable/reassign a binding.
CREATE TABLE opsentis.github_pilot_bindings (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  project_id uuid NOT NULL,
  environment_id uuid NOT NULL,
  repository_id bigint NOT NULL CHECK (repository_id=1490676404),
  enabled boolean NOT NULL DEFAULT false,
  simulated boolean NOT NULL,
  observed_at timestamptz,
  revision integer NOT NULL DEFAULT 0 CHECK (revision>=0),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,environment_id,repository_id),
  FOREIGN KEY (tenant_id,project_id,environment_id)
    REFERENCES opsentis.environments(tenant_id,project_id,id) ON DELETE CASCADE,
  CHECK ((revision=0)=(observed_at IS NULL))
);
ALTER TABLE opsentis.github_pilot_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.github_pilot_bindings FORCE ROW LEVEL SECURITY;
GRANT SELECT ON opsentis.github_pilot_bindings TO opsentis_api,opsentis_sync;
GRANT UPDATE (observed_at,revision) ON opsentis.github_pilot_bindings TO opsentis_sync;
CREATE POLICY github_pilot_visible ON opsentis.github_pilot_bindings
FOR SELECT TO opsentis_api,opsentis_sync USING (
  tenant_id=opsentis.current_tenant() AND enabled AND EXISTS (
    SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p
      ON p.tenant_id=e.tenant_id AND p.id=e.project_id
    WHERE e.tenant_id=github_pilot_bindings.tenant_id AND e.id=github_pilot_bindings.environment_id
      AND e.archived_at IS NULL AND p.archived_at IS NULL
  )
);
CREATE POLICY github_pilot_reconcile ON opsentis.github_pilot_bindings
FOR UPDATE TO opsentis_sync USING (
  tenant_id=opsentis.current_tenant() AND enabled AND EXISTS (
    SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p
      ON p.tenant_id=e.tenant_id AND p.id=e.project_id
    WHERE e.tenant_id=github_pilot_bindings.tenant_id AND e.id=github_pilot_bindings.environment_id
      AND e.archived_at IS NULL AND p.archived_at IS NULL
  )
) WITH CHECK (tenant_id=opsentis.current_tenant() AND enabled);
-- Do not authorize the same real repository for multiple active tenants.
CREATE UNIQUE INDEX github_pilot_one_real_binding
ON opsentis.github_pilot_bindings(repository_id) WHERE enabled AND NOT simulated;
