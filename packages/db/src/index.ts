import pg from "pg";
export function createPool(connectionString: string, max = 3) {
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 1500,
    query_timeout: 1500,
    max,
  });
}

/**
 * Execute trusted repository SQL within a single tenant transaction.
 * tenantId MUST come from authenticated, server-authorized context (F03).
 * This is defense in depth, not protection from arbitrary SQL execution
 * with a compromised runtime credential. Never accept client SQL.
 */
export async function withTenantTransaction<T>(
  pool: pg.Pool,
  tenantId: string,
  operation: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      tenantId,
    )
  ) {
    throw new Error("Invalid tenant UUID");
  }
  const client = await pool.connect();
  let discard = false;
  try {
    // Clear any stale session setting, then scope the context to this transaction.
    await client.query("SELECT set_config('opsentis.tenant_id', '', false)");
    await client.query("BEGIN");
    await client.query("SELECT set_config('opsentis.tenant_id', $1, true)", [
      tenantId,
    ]);
    const result = await operation(client);
    const committed = await client.query("COMMIT");
    if (committed.command !== "COMMIT")
      throw new Error("Transaction did not commit");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    try {
      // Also reset session state on the success path; discard on cleanup failure.
      if (!discard)
        await client.query(
          "SELECT set_config('opsentis.tenant_id', '', false)",
        );
    } catch {
      discard = true;
    }
    client.release(discard);
  }
}

export {
  ConflictError,
  createTicket,
  updateTicket,
  claimOutbox,
  settleOutbox,
  dispatchOutbox,
  consumeEvent,
} from "./transactions.js";
export type { ClaimedEvent } from "./transactions.js";
