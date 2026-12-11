-- Sandbox snapshots are isolated from operational CMDB resources.
CREATE TABLE opsentis.integration_sync (
  tenant_id uuid NOT NULL, mapping_id uuid NOT NULL,
  mapping_version integer NOT NULL CHECK(mapping_version>0),
  revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
  generation integer NOT NULL DEFAULT 1 CHECK(generation>0),
  completed_generation integer,
  cursor text CHECK(cursor IS NULL OR cursor='page-2'),
  last_success timestamptz, failure_code text CHECK(failure_code IN ('rate_limited','unavailable','credential_expired','disconnected','timeout','circuit_open','invalid_cursor')),
  PRIMARY KEY(tenant_id,mapping_id,mapping_version),
  FOREIGN KEY(tenant_id,mapping_id) REFERENCES opsentis.integration_onboarding(tenant_id,id) ON DELETE CASCADE
);
CREATE TABLE opsentis.integration_snapshots (
  tenant_id uuid NOT NULL, mapping_id uuid NOT NULL, mapping_version integer NOT NULL,
  generation integer NOT NULL CHECK(generation>0),
  external_id text NOT NULL CHECK(external_id IN ('fixture-project','fixture-service')),
  kind text NOT NULL CHECK(kind IN ('project','service')),
  PRIMARY KEY(tenant_id,mapping_id,mapping_version,generation,external_id),
  FOREIGN KEY(tenant_id,mapping_id,mapping_version) REFERENCES opsentis.integration_sync(tenant_id,mapping_id,mapping_version) ON DELETE CASCADE
);
ALTER TABLE opsentis.integration_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.integration_sync FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.integration_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.integration_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY sync_api ON opsentis.integration_sync FOR ALL TO opsentis_api USING(tenant_id=opsentis.current_tenant()) WITH CHECK(tenant_id=opsentis.current_tenant());
CREATE POLICY snapshots_api ON opsentis.integration_snapshots FOR ALL TO opsentis_api USING(tenant_id=opsentis.current_tenant()) WITH CHECK(tenant_id=opsentis.current_tenant());
GRANT SELECT,INSERT,UPDATE ON opsentis.integration_sync TO opsentis_api;
GRANT SELECT,INSERT,UPDATE,DELETE ON opsentis.integration_snapshots TO opsentis_api;
