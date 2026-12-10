import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPool,
  withTenantTransaction,
} from "../../packages/db/dist/index.js";

const a = "10000000-0000-0000-0000-000000000001";
const b = "10000000-0000-0000-0000-000000000002";
const service = "50000000-0000-0000-0000-000000000001";
const check = "60000000-0000-0000-0000-000000000001";
const incident = "62000000-0000-0000-0000-000000000001";
const membership = "40000000-0000-0000-0000-000000000001";
const absent = "90000000-0000-0000-0000-000000000001";
const tables = [
  "integrations",
  "checks",
  "check_runs",
  "incidents",
  "alerts",
  "tickets",
  "audit_events",
  "outbox",
];

test("F02.03: operational constraints, partition isolation, cursor and query plans", async () => {
  assert.ok(process.env.DATABASE_URL);
  assert.ok(process.env.WORKER_TEST_URL);
  const api = createPool(process.env.DATABASE_URL, 1);
  const worker = createPool(process.env.WORKER_TEST_URL, 1);
  const query = (pool, tenant, sql, params = []) =>
    withTenantTransaction(pool, tenant, (c) => c.query(sql, params));
  const rejects = (pool, tenant, sql, params, code) =>
    assert.rejects(query(pool, tenant, sql, params), { code });
  try {
    for (const table of tables) {
      assert.equal(
        (await api.query(`SELECT * FROM opsentis.${table}`)).rowCount,
        0,
      );
      for (const tenant of [a, b]) {
        const result = await query(
          api,
          tenant,
          `SELECT DISTINCT tenant_id FROM opsentis.${table}`,
        );
        assert.deepEqual(result.rows, [{ tenant_id: tenant }]);
      }
    }
    const insertCases = [
      [
        "integrations",
        "tenant_id,provider,external_id",
        "$1,'github','cross'",
        [],
      ],
      [
        "checks",
        "tenant_id,service_id,slug,kind,interval_seconds,timeout_ms",
        "$1,$2,'cross','http',60,1000",
        [service],
      ],
      ["incidents", "tenant_id,title,severity", "$1,'Cross','high'", []],
      [
        "alerts",
        "tenant_id,check_id,fingerprint,severity",
        "$1,$2,'cross','high'",
        [check],
      ],
      ["tickets", "tenant_id,subject,priority", "$1,'Cross','normal'", []],
      [
        "audit_events",
        "tenant_id,actor_kind,action,resource_id,correlation_id",
        "$1,'system','test.cross',gen_random_uuid(),gen_random_uuid()",
        [],
      ],
      [
        "outbox",
        "tenant_id,event_type,resource_id,correlation_id",
        "$1,'test.cross',gen_random_uuid(),gen_random_uuid()",
        [],
      ],
    ];
    for (const [table, cols, vals, extra] of insertCases) {
      await rejects(
        api,
        a,
        `INSERT INTO opsentis.${table}(${cols}) VALUES(${vals})`,
        [b, ...extra],
        "42501",
      );
      await rejects(api, a, `DELETE FROM opsentis.${table}`, [], "42501");
    }
    const runsSql =
      "INSERT INTO opsentis.check_runs(tenant_id,check_id,occurred_at,finished_at,status,latency_ms) VALUES($1,$2,now(),now(),'up',12)";
    await rejects(worker, a, runsSql, [b, check], "42501");
    await rejects(api, a, runsSql, [a, check], "42501");
    assert.equal((await query(worker, a, runsSql, [a, check])).rowCount, 1);
    for (const table of [
      "integrations",
      "checks",
      "incidents",
      "alerts",
      "tickets",
    ]) {
      const result = await query(
        api,
        a,
        `UPDATE opsentis.${table} SET version=version+1 WHERE tenant_id=$1`,
        [b],
      );
      assert.equal(result.rowCount, 0);
      await rejects(
        api,
        a,
        `UPDATE opsentis.${table} SET tenant_id=$1`,
        [b],
        "42501",
      );
    }
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.integrations(tenant_id,provider,external_id) VALUES($1,'github','same')",
      [a],
      "23505",
    );
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.integrations(tenant_id,provider,external_id,status) VALUES($1,'github','invalid','active')",
      [a],
      "23514",
    );
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.checks(tenant_id,service_id,slug,kind,interval_seconds,timeout_ms) VALUES($1,$2,'invalid','http',5,6000)",
      [a, service],
      "23514",
    );
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.checks(tenant_id,service_id,slug,kind,interval_seconds,timeout_ms) VALUES($1,$2,'invalid','http',60,1000)",
      [a, absent],
      "23503",
    );
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.alerts(tenant_id,check_id,fingerprint,severity) VALUES($1,$2,'same','high')",
      [a, check],
      "23505",
    );
    await rejects(
      api,
      a,
      "UPDATE opsentis.incidents SET status='resolved' WHERE id=$1",
      [incident],
      "23514",
    );
    await rejects(
      api,
      a,
      "UPDATE opsentis.tickets SET status='closed'",
      [],
      "23514",
    );
    await rejects(
      worker,
      a,
      "INSERT INTO opsentis.check_runs(tenant_id,check_id,occurred_at,finished_at,status) VALUES($1,$2,now(),now()-interval '1 second','up')",
      [a, check],
      "23514",
    );
    await rejects(
      api,
      a,
      "UPDATE opsentis.audit_events SET action='changed'",
      [],
      "42501",
    );
    await rejects(
      worker,
      a,
      "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,action,resource_id,correlation_id) VALUES($1,'member',$2,'test.fake',gen_random_uuid(),gen_random_uuid())",
      [a, membership],
      "42501",
    );
    await rejects(
      api,
      a,
      "INSERT INTO opsentis.outbox(tenant_id,event_type,resource_id,correlation_id,status) VALUES($1,'test.fake',gen_random_uuid(),gen_random_uuid(),'failed')",
      [a],
      "42501",
    );
    await rejects(api, a, "SELECT * FROM opsentis.check_runs_p0", [], "42501");
    await rejects(
      worker,
      a,
      "SELECT * FROM opsentis.audit_events_p0",
      [],
      "42501",
    );
    await rejects(
      worker,
      a,
      "SELECT * FROM opsentis.integrations",
      [],
      "42501",
    );
    // A real check in B must not be attachable to an A run.
    await rejects(worker, a, runsSql, [a, absent], "23503");
    const duplicate = (
      await query(worker, a, "SELECT id FROM opsentis.check_runs LIMIT 1")
    ).rows[0].id;
    await rejects(
      worker,
      a,
      "INSERT INTO opsentis.check_runs(tenant_id,id,check_id,occurred_at,finished_at,status) VALUES($1,$2,$3,now(),now(),'up')",
      [a, duplicate, check],
      "23505",
    );
    await withTenantTransaction(api, a, async (c) => {
      // PostgreSQL cursor values must preserve microseconds. Use text from server.
      const select =
        "SELECT id,occurred_at::text AS cursor FROM opsentis.check_runs WHERE tenant_id=$1 AND check_id=$2";
      const order = " ORDER BY occurred_at DESC,id DESC";
      const expected = (await c.query(select + order, [a, check])).rows;
      const seen = [];
      let cursor;
      for (;;) {
        const page = (
          await c.query(
            select +
              (cursor
                ? " AND (occurred_at,id)<($3::timestamptz,$4::uuid)"
                : "") +
              order +
              " LIMIT 100",
            cursor ? [a, check, cursor.cursor, cursor.id] : [a, check],
          )
        ).rows;
        if (!page.length) break;
        seen.push(...page);
        cursor = page.at(-1);
      }
      assert.equal(expected.length, 1201);
      assert.deepEqual(seen, expected);
      assert.equal(new Set(seen.map((r) => r.id)).size, seen.length);
      const sql =
        "SELECT id, occurred_at FROM opsentis.check_runs WHERE tenant_id=$1 AND check_id=$2 ORDER BY occurred_at DESC,id DESC LIMIT 100";
      const natural = (
        await c.query("EXPLAIN (FORMAT JSON) " + sql, [a, check])
      ).rows[0]["QUERY PLAN"];
      console.log("Natural history plan:", JSON.stringify(natural));
      // Diagnostic proves that index ordering is available, not a benchmark.
      await c.query("SET LOCAL enable_seqscan=off");
      const plan = (await c.query("EXPLAIN (FORMAT JSON) " + sql, [a, check]))
        .rows[0]["QUERY PLAN"];
      const dump = JSON.stringify(plan);
      console.log("Indexed history plan:", dump);
      assert.match(dump, /Index (Only )?Scan/);
      assert.doesNotMatch(dump, /"Node Type":"Sort"/);
      assert.equal(new Set(dump.match(/check_runs_p[0-3]/g)).size, 1);
      const pending = (
        await c.query(
          "EXPLAIN (FORMAT JSON) SELECT id FROM opsentis.outbox WHERE tenant_id=$1 AND status='pending' ORDER BY available_at,id LIMIT 100",
          [a],
        )
      ).rows[0]["QUERY PLAN"];
      console.log("Pending outbox plan:", JSON.stringify(pending));
      assert.match(JSON.stringify(pending), /outbox_pending_idx/);
    });
  } finally {
    await Promise.all([api.end(), worker.end()]);
  }
});
