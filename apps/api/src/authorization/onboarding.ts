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
export async function mutateOnboarding(
  c: Client,
  tenant: string,
  b: Record<string, unknown>,
) {
  const { action, id, version, projectId, environmentId, adapter, scenario } =
    b;
  if (
    typeof action !== "string" ||
    !["create", "modify", "test", "revoke", "schedule", "pause"].includes(
      action,
    )
  )
    throw new BadRequestException();
  const keys =
    action === "create"
      ? ["projectId", "environmentId", "adapter"]
      : action === "modify"
        ? ["id", "version", "projectId", "environmentId", "adapter"]
        : action === "test"
          ? ["id", "version", "scenario"]
          : ["id", "version"];
  if (Object.keys(b).some((k) => !["kind", "action", ...keys].includes(k)))
    throw new BadRequestException();
  if (action === "create" || action === "modify") {
    if (
      !uuid(projectId) ||
      !uuid(environmentId) ||
      (adapter !== "sandbox" && adapter !== "simulated")
    )
      throw new BadRequestException();
  }
  if (
    action !== "create" &&
    (!uuid(id) ||
      !Number.isSafeInteger(version) ||
      Number(version) < 1 ||
      Number(version) > 2147483646)
  )
    throw new BadRequestException();
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text,17))", [
    tenant,
  ]);
  try {
    if (action === "create") {
      const result = await c.query(
        "INSERT INTO opsentis.integration_onboarding(tenant_id,project_id,environment_id,adapter) SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=$1 AND e.project_id=$2 AND e.id=$3 AND e.archived_at IS NULL AND p.archived_at IS NULL) RETURNING id,version,state,health",
        [tenant, projectId, environmentId, adapter],
      );
      if (!result.rowCount) throw new ConflictException();
      return result.rows[0];
    }
    const row = (
      await c.query(
        "SELECT i.id,i.adapter,i.state FROM opsentis.integration_onboarding i JOIN opsentis.environments e ON e.tenant_id=i.tenant_id AND e.id=i.environment_id JOIN opsentis.projects p ON p.tenant_id=i.tenant_id AND p.id=i.project_id WHERE i.tenant_id=$1 AND i.id=$2 AND i.version=$3 AND i.state<>'revoked' AND (e.archived_at IS NULL AND p.archived_at IS NULL OR $4='revoke') FOR UPDATE OF i",
        [tenant, id, version, action],
      )
    ).rows[0];
    if (!row) throw new ConflictException();
    if (action === "schedule" || action === "pause") {
      if (row.state !== "tested") throw new ConflictException();
      const result = await c.query(
        "UPDATE opsentis.integration_onboarding SET auto_sync=$4 WHERE tenant_id=$1 AND id=$2 AND version=$3 RETURNING id,version,state,health,auto_sync",
        [tenant, id, version, action === "schedule"],
      );
      return result.rows[0];
    }
    if (action === "modify") {
      const result = await c.query(
        "UPDATE opsentis.integration_onboarding SET project_id=$4,environment_id=$5,adapter=$6,state='draft',failure_code=NULL,auto_sync=false,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2 AND version=$3 AND EXISTS(SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=$1 AND e.project_id=$4 AND e.id=$5 AND e.archived_at IS NULL AND p.archived_at IS NULL) RETURNING id,version,state,health",
        [tenant, id, version, projectId, environmentId, adapter],
      );
      if (!result.rowCount) throw new ConflictException();
      return result.rows[0];
    }
    if (
      action === "test" &&
      scenario !== undefined &&
      (row.adapter !== "simulated" ||
        typeof scenario !== "string" ||
        !["ok", "429", "500", "expired", "offline", "slow", "partial"].includes(
          scenario,
        ))
    )
      throw new BadRequestException();
    let calls = 0;
    const connector =
      row.adapter === "sandbox"
        ? sandboxConnector({ timeoutMs: 200 })
        : createSimulatedConnector(
            () =>
              scenario === "partial"
                ? ++calls === 1
                  ? "ok"
                  : "500"
                : ((scenario ?? "ok") as Scenario),
            {
              timeoutMs: 200,
            },
          );
    let state = "tested",
      failure: string | null = null;
    if (action === "revoke") {
      await connector.revoke();
      state = "revoked";
    } else {
      try {
        await connector.check();
        await connector.discover();
      } catch (error) {
        state = "failed";
        failure = error instanceof ConnectorError ? error.code : "unavailable";
      }
    }
    const result = await c.query(
      "UPDATE opsentis.integration_onboarding SET state=$4,failure_code=$5,auto_sync=false,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2 AND version=$3 RETURNING id,version,state,health,failure_code",
      [tenant, id, version, state, failure],
    );
    if (!result.rowCount) throw new ConflictException();
    return result.rows[0];
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") throw new ConflictException();
    if (code === "23503" || code === "23514") throw new BadRequestException();
    throw error;
  }
}
