-- Assignments and credentials are provisioned by a privileged operator, never by API SQL.
CREATE TABLE opsentis.role_assignments (
 tenant_id uuid NOT NULL,
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 membership_id uuid NOT NULL,
 project_id uuid,
 role text NOT NULL CHECK (role IN ('owner','noc','soc','devops','agent','supervisor','finance','customer','wallboard','auditor')),
 FOREIGN KEY (tenant_id,membership_id) REFERENCES opsentis.memberships(tenant_id,id) ON DELETE CASCADE,
 FOREIGN KEY (tenant_id,project_id) REFERENCES opsentis.projects(tenant_id,id) ON DELETE CASCADE,
 UNIQUE NULLS NOT DISTINCT (tenant_id,membership_id,project_id,role),
 CHECK (role <> 'owner' OR project_id IS NULL)
);
CREATE TABLE opsentis.service_accounts (
 tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id) ON DELETE CASCADE,
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL,
 token_digest text NOT NULL CHECK (token_digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 FOREIGN KEY (tenant_id,project_id) REFERENCES opsentis.projects(tenant_id,id) ON DELETE CASCADE,
 UNIQUE (token_digest),
 UNIQUE (tenant_id,id)
);
CREATE TABLE opsentis.service_scopes (
 tenant_id uuid NOT NULL,
 account_id uuid NOT NULL,
 scope text NOT NULL CHECK (scope IN ('catalog:read','monitor:read','monitor:write','telemetry:read','devops:read')),
 PRIMARY KEY (tenant_id,account_id,scope),
 FOREIGN KEY (tenant_id,account_id) REFERENCES opsentis.service_accounts(tenant_id,id) ON DELETE CASCADE
);
ALTER TABLE opsentis.role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.role_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.service_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.service_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.service_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.service_scopes FORCE ROW LEVEL SECURITY;
GRANT SELECT ON opsentis.role_assignments,opsentis.service_accounts,opsentis.service_scopes TO opsentis_api;
CREATE POLICY role_assignments_read ON opsentis.role_assignments FOR SELECT TO opsentis_api USING (tenant_id=opsentis.current_tenant());
CREATE POLICY service_accounts_read ON opsentis.service_accounts FOR SELECT TO opsentis_api USING (tenant_id=opsentis.current_tenant());
CREATE POLICY service_scopes_read ON opsentis.service_scopes FOR SELECT TO opsentis_api USING (tenant_id=opsentis.current_tenant());
