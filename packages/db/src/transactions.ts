import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import { withTenantTransaction } from "./index.js";

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}
type Context = { tenantId: string; actorId: string; key: string };
type Ticket = {
  id: string;
  version: number;
  subject: string;
  priority: string;
};
type Priority = "low" | "normal" | "high" | "urgent";

function validate(subject: string, priority: Priority) {
  if (
    typeof subject !== "string" ||
    subject.trim().length < 1 ||
    subject.trim().length > 200
  )
    throw new Error("Invalid subject");
  if (!["low", "normal", "high", "urgent"].includes(priority))
    throw new Error("Invalid priority");
}

async function idempotent(
  pool: pg.Pool,
  ctx: Context,
  scope: "ticket.create" | "ticket.update",
  body: unknown[],
  action: (client: pg.PoolClient) => Promise<Ticket>,
): Promise<Ticket> {
  if (typeof ctx.key !== "string" || !/^[a-zA-Z0-9_.:-]{1,128}$/.test(ctx.key))
    throw new Error("Invalid idempotency key");
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  return withTenantTransaction(pool, ctx.tenantId, async (client) => {
    // The caller must validate actor identity in F03; FK also enforces membership scope.
    const reserved = await client.query(
      "INSERT INTO opsentis.idempotency_keys(tenant_id,actor_id,scope,key,request_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING key",
      [ctx.tenantId, ctx.actorId, scope, ctx.key, hash],
    );
    if (!reserved.rowCount) {
      const prior = (
        await client.query(
          "SELECT request_hash,response FROM opsentis.idempotency_keys WHERE tenant_id=$1 AND actor_id=$2 AND scope=$3 AND key=$4",
          [ctx.tenantId, ctx.actorId, scope, ctx.key],
        )
      ).rows[0];
      if (!prior || prior.request_hash !== hash || !prior.response)
        throw new ConflictError("Idempotency conflict");
      return prior.response as Ticket;
    }
    const result = await action(client);
    const correlation = randomUUID();
    const event =
      scope === "ticket.create" ? "ticket.created" : "ticket.updated";
    await client.query(
      "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,action,resource_id,correlation_id) VALUES($1,'member',$2,$3,$4,$5)",
      [ctx.tenantId, ctx.actorId, event, result.id, correlation],
    );
    // Only allowlisted metadata, no subject or other potentially private content.
    await client.query(
      "INSERT INTO opsentis.outbox(tenant_id,event_type,resource_id,correlation_id,payload) VALUES($1,$2,$3,$4,$5)",
      [
        ctx.tenantId,
        event,
        result.id,
        correlation,
        JSON.stringify({ version: result.version }),
      ],
    );
    await client.query(
      "UPDATE opsentis.idempotency_keys SET response=$5 WHERE tenant_id=$1 AND actor_id=$2 AND scope=$3 AND key=$4",
      [ctx.tenantId, ctx.actorId, scope, ctx.key, JSON.stringify(result)],
    );
    return result;
  });
}

export async function createTicket(
  pool: pg.Pool,
  ctx: Context,
  input: { subject: string; priority: Priority },
): Promise<Ticket> {
  validate(input.subject, input.priority);
  const subject = input.subject.trim();
  return idempotent(
    pool,
    ctx,
    "ticket.create",
    [subject, input.priority],
    async (client) => {
      const r = await client.query(
        "INSERT INTO opsentis.tickets(tenant_id,subject,priority) VALUES($1,$2,$3) RETURNING id,version,subject,priority",
        [ctx.tenantId, subject, input.priority],
      );
      return r.rows[0] as Ticket;
    },
  );
}

export async function updateTicket(
  pool: pg.Pool,
  ctx: Context,
  input: { id: string; version: number; subject: string; priority: Priority },
): Promise<Ticket> {
  validate(input.subject, input.priority);
  if (!Number.isSafeInteger(input.version) || input.version < 1)
    throw new Error("Invalid version");
  const subject = input.subject.trim();
  return idempotent(
    pool,
    ctx,
    "ticket.update",
    [input.id, input.version, subject, input.priority],
    async (client) => {
      const r = await client.query(
        "UPDATE opsentis.tickets SET subject=$4,priority=$5,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2 AND version=$3 RETURNING id,version,subject,priority",
        [ctx.tenantId, input.id, input.version, subject, input.priority],
      );
      if (!r.rowCount) throw new ConflictError("Resource or version conflict");
      return r.rows[0] as Ticket;
    },
  );
}

export type ClaimedEvent = {
  id: string;
  tenant_id: string;
  lease_token: string;
  attempts: number;
};
const MAX_ATTEMPTS = 5;
export async function claimOutbox(
  pool: pg.Pool,
  tenantId: string,
  limit = 10,
  leaseMs = 30000,
): Promise<ClaimedEvent[]> {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(leaseMs) ||
    leaseMs < 100 ||
    leaseMs > 300000
  )
    throw new Error("Invalid claim bounds");
  return withTenantTransaction(pool, tenantId, async (client) => {
    await client.query(
      "UPDATE opsentis.outbox SET status='failed',lease_token=NULL,lease_until=NULL WHERE tenant_id=$1 AND status='pending' AND attempts >= $2 AND (lease_until IS NULL OR lease_until<=now())",
      [tenantId, MAX_ATTEMPTS],
    );
    const result = await client.query(
      "WITH picked AS (SELECT id FROM opsentis.outbox WHERE tenant_id=$1 AND status='pending' AND available_at<=now() AND attempts<$4 AND (lease_until IS NULL OR lease_until<=now()) ORDER BY available_at,id LIMIT $2 FOR UPDATE SKIP LOCKED) UPDATE opsentis.outbox o SET lease_token=gen_random_uuid(),lease_until=now()+$3*interval '1 millisecond',attempts=o.attempts+1 FROM picked WHERE o.tenant_id=$1 AND o.id=picked.id RETURNING o.id,o.tenant_id,o.lease_token,o.attempts",
      [tenantId, limit, leaseMs, MAX_ATTEMPTS],
    );
    return result.rows as ClaimedEvent[];
  });
}
export async function settleOutbox(
  pool: pg.Pool,
  event: ClaimedEvent,
  published: boolean,
): Promise<boolean> {
  return withTenantTransaction(pool, event.tenant_id, async (client) => {
    const r = await client.query(
      "UPDATE opsentis.outbox SET status=CASE WHEN $4 THEN 'published' WHEN attempts >= $5 THEN 'failed' ELSE 'pending' END,published_at=CASE WHEN $4 THEN now() ELSE NULL END,available_at=CASE WHEN $4 THEN available_at ELSE now()+least(60, power(2,attempts)) * interval '1 second' END,lease_token=NULL,lease_until=NULL WHERE tenant_id=$1 AND id=$2 AND lease_token=$3 AND lease_until>now() AND status='pending'",
      [event.tenant_id, event.id, event.lease_token, published, MAX_ATTEMPTS],
    );
    return r.rowCount === 1;
  });
}
export async function dispatchOutbox(
  pool: pg.Pool,
  tenantId: string,
  publish: (event: ClaimedEvent) => Promise<void>,
): Promise<number> {
  const claimed = await claimOutbox(pool, tenantId);
  let count = 0;
  for (const event of claimed) {
    try {
      await publish(event);
    } catch {
      await settleOutbox(pool, event, false);
      continue;
    }
    if (await settleOutbox(pool, event, true)) count++;
  }
  return count;
}
export async function consumeEvent(
  pool: pg.Pool,
  tenantId: string,
  eventId: string,
): Promise<boolean> {
  return withTenantTransaction(pool, tenantId, async (client) => {
    const r = await client.query(
      "INSERT INTO opsentis.event_receipts(tenant_id,event_id) SELECT tenant_id,id FROM opsentis.outbox WHERE tenant_id=$1 AND id=$2 ON CONFLICT DO NOTHING RETURNING event_id",
      [tenantId, eventId],
    );
    return r.rowCount === 1;
  });
}
