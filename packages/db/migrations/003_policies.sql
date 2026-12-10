-- Trusted server supplies the tenant; never expose SQL or this context to clients.
CREATE FUNCTION opsentis.current_tenant() RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $$ SELECT nullif(current_setting('opsentis.tenant_id', true), '')::uuid $$;
REVOKE ALL ON FUNCTION opsentis.current_tenant() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION opsentis.current_tenant() TO opsentis_api, opsentis_worker;
GRANT USAGE ON SCHEMA opsentis TO opsentis_worker;
-- Organization and membership administration remains privileged until F03.
GRANT SELECT ON opsentis.organizations, opsentis.memberships TO opsentis_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON opsentis.projects, opsentis.environments, opsentis.services TO opsentis_api;
GRANT SELECT ON opsentis.organizations, opsentis.projects, opsentis.environments, opsentis.services TO opsentis_worker;

CREATE POLICY organization_read ON opsentis.organizations FOR SELECT
TO opsentis_api, opsentis_worker USING (id = opsentis.current_tenant());
CREATE POLICY membership_read ON opsentis.memberships FOR SELECT
TO opsentis_api USING (tenant_id = opsentis.current_tenant());
CREATE POLICY projects_api ON opsentis.projects FOR ALL TO opsentis_api
USING (tenant_id = opsentis.current_tenant()) WITH CHECK (tenant_id = opsentis.current_tenant());
CREATE POLICY environments_api ON opsentis.environments FOR ALL TO opsentis_api
USING (tenant_id = opsentis.current_tenant()) WITH CHECK (tenant_id = opsentis.current_tenant());
CREATE POLICY services_api ON opsentis.services FOR ALL TO opsentis_api
USING (tenant_id = opsentis.current_tenant()) WITH CHECK (tenant_id = opsentis.current_tenant());
CREATE POLICY projects_worker ON opsentis.projects FOR SELECT TO opsentis_worker
USING (tenant_id = opsentis.current_tenant());
CREATE POLICY environments_worker ON opsentis.environments FOR SELECT TO opsentis_worker
USING (tenant_id = opsentis.current_tenant());
CREATE POLICY services_worker ON opsentis.services FOR SELECT TO opsentis_worker
USING (tenant_id = opsentis.current_tenant());
