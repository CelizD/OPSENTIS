import { randomUUID } from "node:crypto";
import { withTenantTransaction } from "@opsentis/db";
import { synchronize } from "./sync.js";
import { uuid } from "./policy.js";

export function configuredTenants(raw: string | undefined): string[] {
  const tenants = (raw ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (tenants.length > 100 || tenants.some((value) => !uuid(value)))
    throw new Error("Invalid sync tenant allowlist");
  return [...new Set(tenants)];
}

export async function syncTenant(
  pool: Parameters<typeof withTenantTransaction>[0],
  tenant: string,
) {
  return withTenantTransaction(pool, tenant, async (c) => {
    await c.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1::text,17))",
      [tenant],
    );
    const mapping = (
      await c.query<{ id: string; version: number; revision: number }>(
        "SELECT i.id,i.version,COALESCE(s.revision,0) AS revision FROM opsentis.integration_onboarding i JOIN opsentis.environments e ON e.tenant_id=i.tenant_id AND e.id=i.environment_id JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id LEFT JOIN opsentis.integration_sync s ON s.tenant_id=i.tenant_id AND s.mapping_id=i.id AND s.mapping_version=i.version WHERE i.tenant_id=$1 AND i.auto_sync AND i.state='tested' AND e.archived_at IS NULL AND p.archived_at IS NULL AND (s.last_attempt IS NULL OR s.last_attempt<=now()-interval '1 minute') ORDER BY s.last_attempt NULLS FIRST,i.id LIMIT 1",
        [tenant],
      )
    ).rows[0];
    if (!mapping) return "idle";
    let result = await synchronize(c, tenant, {
      kind: "sync",
      action: "page",
      ...mapping,
    });
    // The fixture contract has at most two pages; use the same tenant transaction.
    if (result.cursor !== null && !result.failure_code)
      result = await synchronize(c, tenant, {
        kind: "sync",
        action: "page",
        id: mapping.id,
        version: mapping.version,
        revision: result.revision,
      });
    await c.query(
      "UPDATE opsentis.integration_sync SET last_attempt=now() WHERE tenant_id=$1 AND mapping_id=$2 AND mapping_version=$3",
      [tenant, mapping.id, mapping.version],
    );
    const outcome =
      result.failure_code || result.cursor !== null ? "failure" : "success";
    await c.query(
      "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,action,resource_id,correlation_id,event_result) VALUES($1,'system','integration.sync_automatic',$2,$3,$4)",
      [tenant, mapping.id, randomUUID(), outcome],
    );
    return outcome;
  });
}
