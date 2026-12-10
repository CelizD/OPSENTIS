-- Administrative lifecycle controls: no runtime grants.
CREATE TABLE opsentis.retention_policies (
  tenant_id uuid PRIMARY KEY REFERENCES opsentis.organizations(id),
  check_run_days integer NOT NULL DEFAULT 30 CHECK (check_run_days BETWEEN 14 AND 365),
  audit_days integer NOT NULL DEFAULT 365 CHECK (audit_days BETWEEN 365 AND 3650),
  legal_hold boolean NOT NULL DEFAULT false
);
ALTER TABLE opsentis.retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.retention_policies FORCE ROW LEVEL SECURITY;
-- Tombstone contains only an organization UUID and time, never member identity.
CREATE TABLE opsentis.lifecycle_tombstones (
  tenant_id uuid PRIMARY KEY,
  erased_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE opsentis.lifecycle_tombstones ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.lifecycle_tombstones FORCE ROW LEVEL SECURITY;
