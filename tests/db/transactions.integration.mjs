import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  createPool,
  withTenantTransaction,
  createTicket,
  updateTicket,
  claimOutbox,
  settleOutbox,
  consumeEvent,
  dispatchOutbox,
} from "../../packages/db/dist/index.js";

const a = "10000000-0000-0000-0000-000000000001";
const b = "10000000-0000-0000-0000-000000000002";
const actorId = "40000000-0000-0000-0000-000000000001";
const ctx = (tenantId, key) => ({ tenantId, actorId, key });

test("F02.04: atomic tickets, concurrent idempotency, optimistic conflict, lease recovery and receipt deduplication", async () => {
  const api = createPool(process.env.DATABASE_URL, 3);
  const worker = createPool(process.env.WORKER_TEST_URL, 3);
  const q = (pool, tenant, sql, params = []) =>
    withTenantTransaction(pool, tenant, (c) => c.query(sql, params));
  try {
    const input = { subject: "Atomic test", priority: "normal" };
    const [first, second] = await Promise.all([
      createTicket(api, ctx(a, "same"), input),
      createTicket(api, ctx(a, "same"), input),
    ]);
    assert.deepEqual(first, second);
    const other = await createTicket(api, ctx(b, "same"), input);
    assert.notEqual(first.id, other.id);
    await assert.rejects(
      createTicket(api, ctx(a, "same"), { ...input, subject: "Changed" }),
      { name: "ConflictError" },
    );
    const results = await Promise.allSettled([
      updateTicket(api, ctx(a, "edit-one"), {
        id: first.id,
        version: 1,
        subject: "Edited one",
        priority: "high",
      }),
      updateTicket(api, ctx(a, "edit-two"), {
        id: first.id,
        version: 1,
        subject: "Edited two",
        priority: "urgent",
      }),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      results.filter(
        (r) => r.status === "rejected" && r.reason.name === "ConflictError",
      ).length,
      1,
    );
    await assert.rejects(
      updateTicket(api, ctx(b, "cross"), {
        id: first.id,
        version: 2,
        subject: "Cross",
        priority: "low",
      }),
      { name: "ConflictError" },
    );
    const counts = await q(
      api,
      a,
      "SELECT (SELECT count(*)::int FROM opsentis.tickets WHERE id=$1) AS tickets,(SELECT count(*)::int FROM opsentis.audit_events WHERE resource_id=$1) AS audit,(SELECT count(*)::int FROM opsentis.outbox WHERE resource_id=$1) AS events,(SELECT count(*)::int FROM opsentis.idempotency_keys WHERE key IN ('edit-one','edit-two')) AS edits",
      [first.id],
    );
    assert.deepEqual(counts.rows[0], {
      tickets: 1,
      audit: 2,
      events: 2,
      edits: 1,
    });
    // Force failure after mutation, before commit; verify no effect or reservation.
    await assert.rejects(
      q(
        api,
        a,
        "INSERT INTO opsentis.idempotency_keys(tenant_id,actor_id,scope,key,request_hash) VALUES($1,$2,'ticket.create','invalid-actor',repeat('a',64))",
        [a, "90000000-0000-0000-0000-000000000001"],
      ),
      { code: "23503" },
    );
    await assert.rejects(
      withTenantTransaction(api, a, async (c) => {
        await c.query(
          "INSERT INTO opsentis.tickets(tenant_id,subject,priority) VALUES($1,'rollback-atomic','low')",
          [a],
        );
        await c.query(
          "INSERT INTO opsentis.outbox(tenant_id,event_type,resource_id,correlation_id,payload) VALUES($1,'invalid event',gen_random_uuid(),gen_random_uuid(),'{}')",
          [a],
        );
      }),
      { code: "23514" },
    );
    assert.equal(
      (
        await q(
          api,
          a,
          "SELECT count(*)::int AS n FROM opsentis.tickets WHERE subject='rollback-atomic'",
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (await api.query("SELECT * FROM opsentis.idempotency_keys")).rowCount,
      0,
    );
    await assert.rejects(
      q(worker, a, "SELECT * FROM opsentis.idempotency_keys"),
      { code: "42501" },
    );
    // Concurrent claims must not overlap. Simulate crash after publication, before DB acknowledgment.
    const [left, right] = await Promise.all([
      claimOutbox(worker, a, 1, 200),
      claimOutbox(worker, a, 1, 200),
    ]);
    assert.equal(left.length, 1);
    assert.equal(right.length, 1);
    assert.notEqual(left[0].id, right[0].id);
    assert.equal(await consumeEvent(worker, a, left[0].id), true);
    assert.equal(await consumeEvent(worker, a, left[0].id), false);
    await delay(300);
    const recovered = await claimOutbox(worker, a, 10, 30000);
    const reclaimed = recovered.find((e) => e.id === left[0].id);
    assert.ok(reclaimed);
    assert.notEqual(reclaimed.lease_token, left[0].lease_token);
    assert.equal(await settleOutbox(worker, left[0], true), false);
    assert.equal(await consumeEvent(worker, a, reclaimed.id), false);
    for (const event of recovered)
      assert.equal(await settleOutbox(worker, event, true), true);
    // Broker failure schedules retry rather than marking published.
    const failed = await createTicket(api, ctx(a, "broker-failure"), {
      subject: "Retry fixture",
      priority: "normal",
    });
    assert.equal(
      await dispatchOutbox(worker, a, async () => {
        throw new Error("broker unavailable");
      }),
      0,
    );
    const retry = (
      await q(
        worker,
        a,
        "SELECT status,attempts,available_at>now() AS delayed,lease_token FROM opsentis.outbox WHERE resource_id=$1",
        [failed.id],
      )
    ).rows[0];
    assert.deepEqual(retry, {
      status: "pending",
      attempts: 1,
      delayed: true,
      lease_token: null,
    });
    for (let attempt = 2; attempt <= 5; attempt++) {
      // Advance only the fixture's schedule, no wall-clock waits for backoff.
      await q(
        worker,
        a,
        "UPDATE opsentis.outbox SET available_at=now() WHERE resource_id=$1",
        [failed.id],
      );
      const items = await claimOutbox(worker, a, 10);
      assert.equal(items.length, 1);
      assert.equal(items[0].attempts, attempt);
      assert.equal(await settleOutbox(worker, items[0], false), true);
    }
    assert.equal(
      (
        await q(
          worker,
          a,
          "SELECT status FROM opsentis.outbox WHERE resource_id=$1",
          [failed.id],
        )
      ).rows[0].status,
      "failed",
    );
    assert.equal((await claimOutbox(worker, a)).length, 0);
    // B's events remain untouched by A's claims.
    assert.equal(
      (
        await q(
          worker,
          b,
          "SELECT count(*)::int AS n FROM opsentis.outbox WHERE attempts<>0",
        )
      ).rows[0].n,
      0,
    );
    // Leave a new real event for the Compose BullMQ worker.
    await createTicket(api, ctx(a, "real-worker"), {
      subject: "Real worker fixture",
      priority: "normal",
    });
  } finally {
    await Promise.all([api.end(), worker.end()]);
  }
});
