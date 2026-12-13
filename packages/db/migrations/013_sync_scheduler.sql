-- Dedicated sandbox sync login; existing outbox worker has no additional rights.
ALTER TABLE opsentis.integration_onboarding ADD COLUMN auto_sync boolean NOT NULL DEFAULT false;
ALTER TABLE opsentis.integration_onboarding ADD CONSTRAINT auto_sync_tested CHECK (NOT auto_sync OR state='tested');
ALTER TABLE opsentis.integration_sync ADD COLUMN last_attempt timestamptz;
GRANT USAGE ON SCHEMA opsentis TO opsentis_sync;
GRANT EXECUTE ON FUNCTION opsentis.current_tenant() TO opsentis_sync;
GRANT SELECT (tenant_id,id,environment_id,adapter,state,version,auto_sync) ON opsentis.integration_onboarding TO opsentis_sync;
GRANT SELECT (tenant_id,id,project_id,archived_at) ON opsentis.environments TO opsentis_sync;
GRANT SELECT (tenant_id,id,archived_at) ON opsentis.projects TO opsentis_sync;
CREATE POLICY sync_onboarding_read ON opsentis.integration_onboarding FOR SELECT TO opsentis_sync USING (tenant_id=opsentis.current_tenant() AND auto_sync AND state='tested' AND EXISTS (SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=integration_onboarding.tenant_id AND e.id=integration_onboarding.environment_id AND e.archived_at IS NULL AND p.archived_at IS NULL));
CREATE POLICY sync_environment_read ON opsentis.environments FOR SELECT TO opsentis_sync USING (tenant_id=opsentis.current_tenant());
CREATE POLICY sync_project_read ON opsentis.projects FOR SELECT TO opsentis_sync USING (tenant_id=opsentis.current_tenant());
GRANT SELECT,INSERT,UPDATE ON opsentis.integration_sync TO opsentis_sync;
GRANT SELECT,INSERT,UPDATE,DELETE ON opsentis.integration_snapshots TO opsentis_sync;
CREATE POLICY scheduled_sync ON opsentis.integration_sync FOR ALL TO opsentis_sync USING (tenant_id=opsentis.current_tenant() AND EXISTS (SELECT 1 FROM opsentis.integration_onboarding i WHERE i.tenant_id=integration_sync.tenant_id AND i.id=integration_sync.mapping_id AND i.version=integration_sync.mapping_version)) WITH CHECK (tenant_id=opsentis.current_tenant() AND EXISTS (SELECT 1 FROM opsentis.integration_onboarding i WHERE i.tenant_id=integration_sync.tenant_id AND i.id=integration_sync.mapping_id AND i.version=integration_sync.mapping_version));
CREATE POLICY scheduled_snapshots ON opsentis.integration_snapshots FOR ALL TO opsentis_sync USING (tenant_id=opsentis.current_tenant() AND EXISTS (SELECT 1 FROM opsentis.integration_onboarding i WHERE i.tenant_id=integration_snapshots.tenant_id AND i.id=integration_snapshots.mapping_id AND i.version=integration_snapshots.mapping_version)) WITH CHECK (tenant_id=opsentis.current_tenant() AND EXISTS (SELECT 1 FROM opsentis.integration_onboarding i WHERE i.tenant_id=integration_snapshots.tenant_id AND i.id=integration_snapshots.mapping_id AND i.version=integration_snapshots.mapping_version));
GRANT INSERT (tenant_id,actor_kind,action,resource_id,correlation_id,event_result) ON opsentis.audit_events TO opsentis_sync;
CREATE POLICY scheduled_sync_audit ON opsentis.audit_events FOR INSERT TO opsentis_sync WITH CHECK (tenant_id=opsentis.current_tenant() AND actor_kind='system' AND action='integration.sync_automatic');
