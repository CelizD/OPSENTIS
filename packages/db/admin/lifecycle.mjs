import { createPool } from "../dist/index.js";

const [action, tenant, confirmation] = process.argv.slice(2);
if (
  process.env.OPSENTIS_MODE !== "sandbox" ||
  process.env.LIFECYCLE_MAINTENANCE !== "confirmed"
)
  throw new Error("Explicit sandbox maintenance required");
if (
  !["export", "retain", "erase"].includes(action) ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    tenant ?? "",
  )
)
  throw new Error("Invalid action or tenant");
if (action === "erase" && confirmation !== "ERASE:" + tenant)
  throw new Error("Tenant confirmation required");
const url = new URL(process.env.LIFECYCLE_DATABASE_URL);
if (url.pathname !== "/opsentis" || url.username !== "opsentis")
  throw new Error("Sandbox administrator only");
const pool = createPool(url.href, 1);
const c = await pool.connect();
try {
  await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  const role = (
    await c.query("SELECT current_database() AS db,current_user AS role")
  ).rows[0];
  if (role.db !== "opsentis" || role.role !== "opsentis")
    throw new Error("Unexpected database");
  const organization = await c.query(
    "SELECT id FROM opsentis.organizations WHERE id=$1 FOR UPDATE",
    [tenant],
  );
  if (!organization.rowCount) throw new Error("Unknown tenant");
  const policy = (
    await c.query(
      "SELECT * FROM opsentis.retention_policies WHERE tenant_id=$1 FOR UPDATE",
      [tenant],
    )
  ).rows[0] ?? { check_run_days: 30, audit_days: 365, legal_hold: false };
  if (action !== "export" && policy.legal_hold) throw new Error("Legal hold");
  let result;
  if (action === "export") {
    // Bounded metadata only: no names, subjects, payloads, credentials or PII.
    const tables = [
      "projects",
      "environments",
      "services",
      "checks",
      "incidents",
      "alerts",
      "tickets",
      "integrations",
    ];
    const data = {};
    for (const table of tables) {
      const rows = (
        await c.query(
          `SELECT id,created_at::text FROM opsentis.${table} WHERE tenant_id=$1 ORDER BY created_at,id LIMIT 101`,
          [tenant],
        )
      ).rows;
      data[table] = { rows: rows.slice(0, 100), truncated: rows.length > 100 };
    }
    result = { tenant, data };
  } else if (action === "retain") {
    const runs = await c.query(
      "DELETE FROM opsentis.check_runs WHERE tenant_id=$1 AND occurred_at<now()-$2*interval '1 day'",
      [tenant, policy.check_run_days],
    );
    const audit = await c.query(
      "DELETE FROM opsentis.audit_events WHERE tenant_id=$1 AND occurred_at<now()-$2*interval '1 day'",
      [tenant, policy.audit_days],
    );
    result = { tenant, checkRuns: runs.rowCount, auditEvents: audit.rowCount };
  } else {
    // Maintenance window: stop writes/dispatch and ensure external copies are handled first.
    const tables = [
      "event_receipts",
      "idempotency_keys",
      "outbox",
      "audit_events",
      "tickets",
      "alerts",
      "incidents",
      "check_runs",
      "checks",
      "integrations",
      "services",
      "environments",
      "projects",
      "memberships",
      "retention_policies",
    ];
    for (const table of tables)
      await c.query(`DELETE FROM opsentis.${table} WHERE tenant_id=$1`, [
        tenant,
      ]);
    await c.query("DELETE FROM opsentis.organizations WHERE id=$1", [tenant]);
    await c.query(
      "INSERT INTO opsentis.lifecycle_tombstones(tenant_id) VALUES($1)",
      [tenant],
    );
    result = { tenant, erased: true };
  }
  await c.query("COMMIT");
  console.log(JSON.stringify(result));
} catch (error) {
  await c.query("ROLLBACK");
  throw error;
} finally {
  c.release();
  await pool.end();
}
