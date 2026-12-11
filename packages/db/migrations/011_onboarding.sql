-- Sandbox onboarding only, separate from live provider integrations.
CREATE TABLE opsentis.integration_onboarding (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  environment_id uuid NOT NULL,
  adapter text NOT NULL CHECK (adapter IN ('sandbox','simulated')),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','tested','failed','revoked')),
  health text NOT NULL DEFAULT 'unknown' CHECK (health='unknown'),
  failure_code text CHECK (failure_code IN ('rate_limited','unavailable','credential_expired','disconnected','timeout','circuit_open','invalid_cursor')),
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id, environment_id, adapter),
  FOREIGN KEY (tenant_id,project_id,environment_id) REFERENCES opsentis.environments(tenant_id,project_id,id) ON DELETE CASCADE,
  CHECK ((state='failed')=(failure_code IS NOT NULL))
);
ALTER TABLE opsentis.integration_onboarding ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.integration_onboarding FORCE ROW LEVEL SECURITY;
CREATE POLICY onboarding_api ON opsentis.integration_onboarding FOR ALL TO opsentis_api
USING (tenant_id=opsentis.current_tenant()) WITH CHECK (tenant_id=opsentis.current_tenant());
GRANT SELECT,INSERT,UPDATE ON opsentis.integration_onboarding TO opsentis_api;
