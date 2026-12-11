import { BadRequestException, ConflictException } from "@nestjs/common";
import { withTenantTransaction } from "@opsentis/db";
import {
  sandboxConnector,
  createSimulatedConnector,
  ConnectorError,
  type Scenario,
} from "@opsentis/integrations";
import { uuid } from "./policy.js";
type Client = Parameters<Parameters<typeof withTenantTransaction>[2]>[0];

export async function synchronize(
  c: Client,
  tenant: string,
  b: Record<string, unknown>,
) {
  const { id, version, revision, scenario } = b;
  if (
    b.action !== "page" ||
    Object.keys(b).some(
      (k) =>
        !["kind", "action", "id", "version", "revision", "scenario"].includes(
          k,
        ),
    ) ||
    !uuid(id) ||
    !Number.isSafeInteger(version) ||
    Number(version) < 1 ||
    !Number.isSafeInteger(revision) ||
    Number(revision) < 0 ||
    Number(revision) > 2147483646
  )
    throw new BadRequestException();
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text,17))", [
    tenant,
  ]);
  const mapping = (
    await c.query(
      "SELECT i.adapter FROM opsentis.integration_onboarding i JOIN opsentis.environments e ON e.tenant_id=i.tenant_id AND e.id=i.environment_id JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE i.tenant_id=$1 AND i.id=$2 AND i.version=$3 AND i.state='tested' AND e.archived_at IS NULL AND p.archived_at IS NULL FOR UPDATE OF i",
      [tenant, id, version],
    )
  ).rows[0];
  if (!mapping) throw new ConflictException();
  if (
    scenario !== undefined &&
    (mapping.adapter !== "simulated" ||
      typeof scenario !== "string" ||
      !["ok", "429", "500", "expired", "offline", "slow", "removed"].includes(
        scenario,
      ))
  )
    throw new BadRequestException();
  await c.query(
    "INSERT INTO opsentis.integration_sync(tenant_id,mapping_id,mapping_version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
    [tenant, id, version],
  );
  const state = (
    await c.query(
      "SELECT revision,generation,cursor FROM opsentis.integration_sync WHERE tenant_id=$1 AND mapping_id=$2 AND mapping_version=$3 FOR UPDATE",
      [tenant, id, version],
    )
  ).rows[0];
  if (!state || state.revision !== revision) throw new ConflictException();
  const connector =
    mapping.adapter === "sandbox"
      ? sandboxConnector({ timeoutMs: 200 })
      : createSimulatedConnector(
          () =>
            (scenario === "removed" ? "ok" : (scenario ?? "ok")) as Scenario,
          {
            timeoutMs: 200,
          },
          scenario === "removed" ? "project-only" : "full",
        );
  let page;
  try {
    page = await connector.sync(state.cursor ?? undefined);
  } catch (error) {
    const failure =
      error instanceof ConnectorError ? error.code : "unavailable";
    const failed = await c.query(
      "UPDATE opsentis.integration_sync SET failure_code=$4,revision=revision+1 WHERE tenant_id=$1 AND mapping_id=$2 AND mapping_version=$3 RETURNING mapping_id AS id,revision,cursor,last_success,failure_code",
      [tenant, id, version, failure],
    );
    return failed.rows[0];
  }
  // Reject unexpected cursors and resource shapes, before publishing any data.
  if (
    page.simulated !== true ||
    page.resources.length > 2 ||
    (page.nextCursor !== null &&
      (page.nextCursor !== "page-2" || state.cursor !== null)) ||
    page.resources.some(
      (r) =>
        !(
          (r.id === "fixture-project" && r.kind === "project") ||
          (r.id === "fixture-service" && r.kind === "service")
        ),
    )
  )
    throw new BadRequestException();
  for (const resource of page.resources)
    await c.query(
      "INSERT INTO opsentis.integration_snapshots(tenant_id,mapping_id,mapping_version,generation,external_id,kind) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(tenant_id,mapping_id,mapping_version,generation,external_id) DO UPDATE SET kind=EXCLUDED.kind",
      [tenant, id, version, state.generation, resource.id, resource.kind],
    );
  if (page.nextCursor === null) {
    // A completed generation atomically replaces the published snapshot.
    await c.query(
      "DELETE FROM opsentis.integration_snapshots WHERE tenant_id=$1 AND mapping_id=$2 AND mapping_version=$3 AND generation<>$4",
      [tenant, id, version, state.generation],
    );
  }
  const updated = await c.query(
    "UPDATE opsentis.integration_sync SET cursor=$4,revision=revision+1,failure_code=NULL,completed_generation=CASE WHEN $4::text IS NULL THEN generation ELSE completed_generation END,last_success=CASE WHEN $4::text IS NULL THEN now() ELSE last_success END,generation=CASE WHEN $4::text IS NULL THEN generation+1 ELSE generation END WHERE tenant_id=$1 AND mapping_id=$2 AND mapping_version=$3 RETURNING mapping_id AS id,revision,cursor,last_success,failure_code",
    [tenant, id, version, page.nextCursor],
  );
  return updated.rows[0];
}
