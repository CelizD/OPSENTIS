#!/bin/sh
set -eu
db() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis "$@"; }
token=$(node -e 'console.log(require("crypto").randomBytes(32).toString("base64url"))')
digest=$(printf %s "$token" | sha256sum | cut -d ' ' -f1)
db <<SQL
INSERT INTO opsentis.memberships(tenant_id,id,issuer,subject) VALUES
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000011','https://id.example/realms/opsentis','owner-fixture'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000012','https://id.example/realms/opsentis','reader-fixture'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000013','https://id.example/realms/opsentis','owner-two-fixture'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000014','https://id.example/realms/opsentis','auditor-fixture');
INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','rbac-test','Other project');
INSERT INTO opsentis.role_assignments(tenant_id,membership_id,project_id,role) VALUES
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000011',NULL,'owner'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000012','20000000-0000-0000-0000-000000000001','devops'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000013',NULL,'owner'),
('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000014',NULL,'auditor');
INSERT INTO opsentis.emergency_requests(tenant_id,id,project_id,requester_id,reason,expires_at) VALUES ('10000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000012','Synthetic emergency fixture',now()+interval '5 minutes');
INSERT INTO opsentis.service_accounts(tenant_id,id,project_id,token_digest,expires_at) VALUES
('10000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','$digest',now()+interval '5 minutes');
INSERT INTO opsentis.service_scopes VALUES ('10000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','catalog:read');
SQL
docker compose exec -T -e RBAC_TOKEN="$token" -e OIDC_SESSION_KEY="$(openssl rand -hex 32)" -e OIDC_ISSUER=https://id.example/realms/opsentis -e OIDC_CLIENT_ID=opsentis -e OIDC_REDIRECT_URI=https://app.example/auth/callback -e API_PORT=19303 api node --test tests/db/rbac.integration.mjs
db -Atc "SELECT count(*) FROM opsentis.projects WHERE tenant_id='10000000-0000-0000-0000-000000000002' AND name='Same'" | grep -x 1
# Real runtime role cannot self-assign permissions even with tenant context.
if docker compose exec -T -e PGPASSWORD="$API_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_api -d opsentis -c "UPDATE opsentis.role_assignments SET role='owner'"; then exit 1; fi
if docker compose exec -T -e PGPASSWORD="$WORKER_DB_PASSWORD" db psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U opsentis_worker -d opsentis -c "SELECT * FROM opsentis.service_accounts"; then exit 1; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
next=$(node packages/db/admin/generate-service-token.mjs "$tmp/token")
replacement=$(cat "$tmp/token")
rotate() {
  docker compose exec -T -e ROTATE_TENANT=10000000-0000-0000-0000-000000000001 -e ROTATE_ACCOUNT=60000000-0000-0000-0000-000000000001 -e ROTATE_PREVIOUS_DIGEST="$digest" -e ROTATE_NEXT_DIGEST="$next" db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis < packages/db/admin/rotate-service.sql
}
rotate
db -Atc "SELECT count(*) FROM opsentis.audit_events WHERE action='credential.rotate' AND resource_id='60000000-0000-0000-0000-000000000001'" | grep -x 1
if rotate; then exit 1; fi
docker compose exec -T -e RBAC_TOKEN="$token" -e RBAC_ROTATED="$replacement" -e OIDC_SESSION_KEY="$(openssl rand -hex 32)" -e OIDC_ISSUER=https://id.example/realms/opsentis -e OIDC_CLIENT_ID=opsentis -e OIDC_REDIRECT_URI=https://app.example/auth/callback -e API_PORT=19303 api node --test tests/db/rbac.integration.mjs
db -c "UPDATE opsentis.service_accounts SET expires_at=now()-interval '1 second' WHERE id='60000000-0000-0000-0000-000000000001'"
docker compose exec -T -e RBAC_TOKEN="$replacement" -e RBAC_REVOKED=1 -e OIDC_SESSION_KEY="$(openssl rand -hex 32)" -e OIDC_ISSUER=https://id.example/realms/opsentis -e OIDC_CLIENT_ID=opsentis -e OIDC_REDIRECT_URI=https://app.example/auth/callback -e API_PORT=19303 api node --test tests/db/rbac.integration.mjs
db -c "UPDATE opsentis.service_accounts SET expires_at=now()+interval '1 hour' WHERE id='60000000-0000-0000-0000-000000000001'"
token=$replacement
db -c "UPDATE opsentis.service_accounts SET revoked_at=now() WHERE id='60000000-0000-0000-0000-000000000001'"
docker compose exec -T -e RBAC_TOKEN="$token" -e RBAC_REVOKED=1 -e OIDC_SESSION_KEY="$(openssl rand -hex 32)" -e OIDC_ISSUER=https://id.example/realms/opsentis -e OIDC_CLIENT_ID=opsentis -e OIDC_REDIRECT_URI=https://app.example/auth/callback -e API_PORT=19303 api node --test tests/db/rbac.integration.mjs

# Integrity verification and immutable audit rows on real PostgreSQL.
db -Atc "SELECT count(*) FROM opsentis.audit_events e WHERE integrity_digest IS DISTINCT FROM opsentis.audit_digest(to_jsonb(e))" | grep -x 0
if db -c "UPDATE opsentis.audit_events SET action='tampered' WHERE action='project.updated'"; then exit 1; fi
db <<'SQL'
BEGIN;
ALTER TABLE opsentis.audit_events DISABLE TRIGGER audit_seal;
UPDATE opsentis.audit_events SET action='tampered' WHERE action='project.updated';
SELECT 1 / CASE WHEN EXISTS (SELECT 1 FROM opsentis.audit_events e WHERE integrity_digest IS DISTINCT FROM opsentis.audit_digest(to_jsonb(e))) THEN 1 ELSE 0 END;
ROLLBACK;
SQL
