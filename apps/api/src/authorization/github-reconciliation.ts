import { randomUUID } from "node:crypto";
import { withTenantTransaction } from "@opsentis/db";
import { uuid } from "./policy.js";

export function validateGitHubObservation(
  input: unknown,
  simulated: boolean,
  now = Date.now(),
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Invalid observation");
  const v = input as Record<string, unknown>;
  if (
    Object.keys(v).sort().join(",") !==
      "observedAt,provider,repositoryId,scope,simulated,tokenRevoked" ||
    v.provider !== "github-app" ||
    v.repositoryId !== 1490676404 ||
    v.scope !== "metadata:read" ||
    v.tokenRevoked !== true ||
    v.simulated !== simulated ||
    typeof v.observedAt !== "string"
  )
    throw new Error("Invalid observation");
  const at = Date.parse(v.observedAt);
  if (
    !Number.isFinite(at) ||
    at > now + 5000 ||
    at < now - 600000 ||
    new Date(at).toISOString() !== v.observedAt
  )
    throw new Error("Invalid observation freshness");
  return new Date(at).toISOString();
}

export async function reconcileGitHub(
  pool: Parameters<typeof withTenantTransaction>[0],
  tenant: string,
  binding: string,
  observation: unknown,
  simulated: boolean,
) {
  if (!uuid(tenant) || !uuid(binding)) throw new Error("Invalid pilot binding");
  const at = validateGitHubObservation(observation, simulated);
  return withTenantTransaction(pool, tenant, async (c) => {
    await c.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1::text,17))",
      [tenant],
    );
    const row = (
      await c.query(
        "SELECT revision,observed_at FROM opsentis.github_pilot_bindings WHERE tenant_id=$1 AND id=$2 AND repository_id=1490676404 AND enabled AND simulated=$3 FOR UPDATE",
        [tenant, binding, simulated],
      )
    ).rows[0];
    if (!row) throw new Error("Pilot binding not authorized");
    if (
      row.observed_at &&
      new Date(row.observed_at).getTime() >= Date.parse(at)
    )
      return "unchanged";
    const updated = await c.query(
      "UPDATE opsentis.github_pilot_bindings SET observed_at=$3,revision=revision+1 WHERE tenant_id=$1 AND id=$2 AND revision=$4 RETURNING revision",
      [tenant, binding, at, row.revision],
    );
    if (updated.rowCount !== 1) throw new Error("Pilot binding changed");
    await c.query(
      "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,action,resource_id,correlation_id,event_result) VALUES($1,'system','integration.sync_automatic',$2,$3,'success')",
      [tenant, binding, randomUUID()],
    );
    return "published";
  });
}
