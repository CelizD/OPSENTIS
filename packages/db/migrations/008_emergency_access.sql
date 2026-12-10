-- Operator creates bounded requests; authenticated organization owners approve through API.
CREATE TABLE opsentis.emergency_requests (
 tenant_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL,
 requester_id uuid NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 10 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 PRIMARY KEY(tenant_id,id),
 FOREIGN KEY(tenant_id,project_id) REFERENCES opsentis.projects(tenant_id,id) ON DELETE CASCADE,
 FOREIGN KEY(tenant_id,requester_id) REFERENCES opsentis.memberships(tenant_id,id) ON DELETE CASCADE,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '15 minutes')
);
CREATE TABLE opsentis.emergency_approvals (
 tenant_id uuid NOT NULL,
 request_id uuid NOT NULL,
 approver_id uuid NOT NULL,
 approved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,request_id,approver_id),
 FOREIGN KEY(tenant_id,request_id) REFERENCES opsentis.emergency_requests(tenant_id,id) ON DELETE CASCADE,
 FOREIGN KEY(tenant_id,approver_id) REFERENCES opsentis.memberships(tenant_id,id) ON DELETE CASCADE
);
ALTER TABLE opsentis.emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.emergency_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.emergency_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.emergency_approvals FORCE ROW LEVEL SECURITY;
GRANT SELECT ON opsentis.emergency_requests,opsentis.emergency_approvals TO opsentis_api;
GRANT INSERT(tenant_id,request_id,approver_id) ON opsentis.emergency_approvals TO opsentis_api;
CREATE POLICY emergency_request_read ON opsentis.emergency_requests FOR SELECT TO opsentis_api USING(tenant_id=opsentis.current_tenant());
CREATE POLICY emergency_approval_read ON opsentis.emergency_approvals FOR SELECT TO opsentis_api USING(tenant_id=opsentis.current_tenant());
CREATE POLICY emergency_approval_insert ON opsentis.emergency_approvals FOR INSERT TO opsentis_api WITH CHECK(
 tenant_id=opsentis.current_tenant() AND EXISTS(
 SELECT 1 FROM opsentis.emergency_requests r JOIN opsentis.role_assignments ra ON ra.tenant_id=r.tenant_id
 WHERE r.tenant_id=emergency_approvals.tenant_id AND r.id=emergency_approvals.request_id
 AND r.requester_id<>emergency_approvals.approver_id AND r.revoked_at IS NULL AND r.expires_at>now()
 AND ra.membership_id=emergency_approvals.approver_id AND ra.role='owner' AND ra.project_id IS NULL)
);
