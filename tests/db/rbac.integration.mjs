import "../../apps/api/node_modules/reflect-metadata/Reflect.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { AuthStore } from "../../apps/api/dist/auth/controller.js";
const a = "10000000-0000-0000-0000-000000000001",
  b = "10000000-0000-0000-0000-000000000002",
  p = "20000000-0000-0000-0000-000000000001",
  p2 = "20000000-0000-0000-0000-000000000002";
const root = "http://127.0.0.1:19303/api/v1/organizations/";
test("real HTTP API + Redis + PostgreSQL RBAC (synthetic authenticated session fixture)", async () => {
  const app = spawn(process.execPath, ["apps/api/dist/main.js"], {
    env: process.env,
    stdio: "inherit",
  });
  const store = new AuthStore();
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch("http://127.0.0.1:19303/health/live")).ok) {
          ready = true;
          break;
        }
      } catch {}
      await delay(100);
    }
    assert.ok(ready);
    await store.ready();
    const session = async (subject) => {
      const { id } = await store.createSession({
        identity: {
          issuer: process.env.OIDC_ISSUER,
          subject,
          expiresAt: Math.floor(Date.now() / 1000) + 120,
          acr: "2",
          authTime: Math.floor(Date.now() / 1000),
        },
        refreshToken: "synthetic-fixture",
      });
      return { Cookie: "__Host-session=" + id };
    };
    const owner = await session("owner-fixture"),
      reader = await session("reader-fixture");
    const service = { Authorization: "Bearer " + process.env.RBAC_TOKEN };
    const url = (tenant, project) => root + tenant + "/projects/" + project;
    const get = (tenant, project, headers = {}) =>
      fetch(url(tenant, project), { headers });
    if (process.env.RBAC_ROTATED) {
      assert.equal((await get(a, p, service)).status, 401);
      assert.equal(
        (
          await get(a, p, {
            Authorization: "Bearer " + process.env.RBAC_ROTATED,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await get(b, p, {
            Authorization: "Bearer " + process.env.RBAC_ROTATED,
          })
        ).status,
        401,
      );
      return;
    }
    if (process.env.RBAC_REVOKED) {
      assert.equal((await get(a, p, service)).status, 401);
      return;
    }
    const patch = (tenant, project, headers, body) =>
      fetch(url(tenant, project), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://app.example",
          ...headers,
        },
        body: JSON.stringify(body),
      });
    assert.equal((await get(a, p)).status, 401);
    assert.equal(
      (await get(a, p, { "X-Role": "owner", "X-Subject": "owner-fixture" }))
        .status,
      401,
    );
    assert.equal(
      (await get(a, p, { Cookie: owner.Cookie + "=invalid" })).status,
      401,
    );
    assert.equal(
      (await get(a, p, { Cookie: owner.Cookie + "; " + owner.Cookie })).status,
      401,
    );
    assert.equal((await get(a, p, reader)).status, 200);
    assert.equal((await get(a, p2, reader)).status, 403);
    assert.equal((await get(b, p, reader)).status, 403);
    assert.equal((await get(b, p, owner)).status, 403);
    assert.equal((await get(a, p2, owner)).status, 200);
    assert.equal((await get(a, p, service)).status, 200);
    assert.equal((await get(a, p2, service)).status, 403);
    assert.equal((await get(b, p, service)).status, 401);
    assert.equal((await get(a, p, { ...service, ...owner })).status, 401);
    const cmdb = (tenant, headers, body) =>
      fetch(root + tenant + "/cmdb", {
        headers: {
          "Content-Type": "application/json",
          Origin: "https://app.example",
          ...headers,
        },
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      });
    assert.equal((await cmdb(a, owner)).status, 200);
    assert.equal((await cmdb(b, owner)).status, 403);
    assert.equal((await cmdb(a, reader)).status, 403);
    assert.equal((await cmdb(a, service)).status, 403);
    const template = { kind: "template", action: "import", templateKey: "qss" };
    assert.equal((await cmdb(b, owner, template)).status, 403);
    assert.equal((await cmdb(a, reader, template)).status, 403);
    assert.equal((await cmdb(a, service, template)).status, 403);
    assert.equal(
      (await cmdb(a, owner, { ...template, templateKey: "unknown" })).status,
      400,
    );
    assert.equal(
      (await cmdb(a, owner, { ...template, url: "https://evil.example" }))
        .status,
      400,
    );
    const imported = await cmdb(a, owner, template);
    assert.equal(imported.status, 201);
    const importedProject = await imported.json();
    assert.equal((await cmdb(a, owner, template)).status, 409);
    const planned = await (await cmdb(a, owner)).json();
    const importedRow = planned.projects.find(
      (row) => row.id === importedProject.id,
    );
    assert.equal(importedRow.name, "QSS");
    assert.equal(importedRow.owner_id, null);
    assert.deepEqual(importedRow.labels, ["volantius-template", "unverified"]);
    assert.ok(
      !planned.environments.some(
        (row) => row.project_id === importedProject.id,
      ),
    );
    assert.ok(
      !planned.services.some((row) => row.project_id === importedProject.id),
    );
    assert.ok(
      !planned.onboarding.some((row) => row.project_id === importedProject.id),
    );
    const create = {
      kind: "project",
      action: "create",
      slug: "cmdb-test",
      name: "CMDB test",
      ownerId: null,
      labels: ["test"],
    };
    assert.equal((await cmdb(a, reader, create)).status, 403);
    assert.equal(
      (await cmdb(a, { ...owner, Origin: "https://evil.example" }, create))
        .status,
      403,
    );
    assert.equal(
      (await cmdb(a, owner, { ...create, secret: "invalid" })).status,
      400,
    );
    const created = await cmdb(a, owner, create);
    assert.equal(created.status, 201);
    const record = await created.json();
    assert.equal((await cmdb(a, owner, create)).status, 409);
    const createChild = async (body) => {
      const response = await cmdb(a, owner, body);
      assert.equal(response.status, 201);
      return response.json();
    };
    const env = await createChild({
      kind: "environment",
      action: "create",
      slug: "sandbox",
      projectId: record.id,
      ownerId: null,
      labels: [],
    });
    const onboarding = {
      kind: "integration",
      action: "create",
      projectId: record.id,
      environmentId: env.id,
      adapter: "simulated",
    };
    assert.equal((await cmdb(b, owner, onboarding)).status, 403);
    assert.equal((await cmdb(a, reader, onboarding)).status, 403);
    assert.equal(
      (await cmdb(a, owner, { ...onboarding, adapter: "https://evil.example" }))
        .status,
      400,
    );
    const draft = await createChild(onboarding);
    assert.equal(draft.state, "draft");
    const failed = await createChild({
      kind: "integration",
      action: "test",
      id: draft.id,
      version: draft.version,
      scenario: "partial",
    });
    assert.equal(failed.state, "failed");
    assert.equal(failed.failure_code, "unavailable");
    const tested = await createChild({
      kind: "integration",
      action: "test",
      id: draft.id,
      version: failed.version,
      scenario: "ok",
    });
    assert.equal(tested.state, "tested");
    assert.equal(tested.health, "unknown");
    const schedule = {
      kind: "integration",
      action: "schedule",
      id: draft.id,
      version: tested.version,
    };
    assert.equal((await cmdb(b, owner, schedule)).status, 403);
    assert.equal((await cmdb(a, reader, schedule)).status, 403);
    assert.equal((await createChild(schedule)).auto_sync, true);
    assert.equal(
      (await createChild({ ...schedule, action: "pause" })).auto_sync,
      false,
    );
    const syncCommand = {
      kind: "sync",
      action: "page",
      id: draft.id,
      version: tested.version,
      revision: 0,
    };
    assert.equal((await cmdb(b, owner, syncCommand)).status, 403);
    assert.equal((await cmdb(a, reader, syncCommand)).status, 403);
    const firstPage = await createChild(syncCommand);
    assert.equal(firstPage.cursor, "page-2");
    assert.equal(firstPage.last_success, null);
    assert.equal((await cmdb(a, owner, syncCommand)).status, 409);
    const snapshot = async () =>
      (await (await cmdb(a, owner)).json()).sync.find(
        (row) => row.id === draft.id,
      );
    assert.equal((await snapshot()).resources, 0);
    const disconnected = await createChild({
      ...syncCommand,
      revision: firstPage.revision,
      scenario: "offline",
    });
    assert.equal(disconnected.failure_code, "disconnected");
    assert.equal(disconnected.cursor, "page-2");
    const complete = await createChild({
      ...syncCommand,
      revision: disconnected.revision,
    });
    assert.equal(complete.cursor, null);
    assert.ok(complete.last_success);
    assert.equal((await snapshot()).resources, 2);
    const nextPage = await createChild({
      ...syncCommand,
      revision: complete.revision,
    });
    const broken = await createChild({
      ...syncCommand,
      revision: nextPage.revision,
      scenario: "500",
    });
    assert.equal((await snapshot()).resources, 2);
    const secondComplete = await createChild({
      ...syncCommand,
      revision: broken.revision,
    });
    const removed = await createChild({
      ...syncCommand,
      revision: secondComplete.revision,
      scenario: "removed",
    });
    assert.equal(removed.cursor, null);
    assert.equal((await snapshot()).resources, 1);
    const modified = await createChild({
      ...onboarding,
      action: "modify",
      id: draft.id,
      version: tested.version,
      adapter: "sandbox",
    });
    assert.equal(modified.state, "draft");
    const revoked = await createChild({
      kind: "integration",
      action: "revoke",
      id: draft.id,
      version: modified.version,
    });
    assert.equal(revoked.state, "revoked");
    assert.equal(
      (
        await cmdb(a, owner, {
          kind: "integration",
          action: "test",
          id: draft.id,
          version: revoked.version,
        })
      ).status,
      409,
    );
    // Dedicated QSS planning-template pilot, with synthetic resources only.
    const pilotEnv = await createChild({
      kind: "environment",
      action: "create",
      slug: "pilot-sandbox",
      projectId: importedProject.id,
      ownerId: null,
      labels: ["synthetic"],
    });
    const pilot = await createChild({
      kind: "integration",
      action: "create",
      projectId: importedProject.id,
      environmentId: pilotEnv.id,
      adapter: "sandbox",
    });
    const pilotTest = await createChild({
      kind: "integration",
      action: "test",
      id: pilot.id,
      version: pilot.version,
    });
    assert.equal(pilotTest.health, "unknown");
    const pilotCommand = {
      kind: "sync",
      action: "page",
      id: pilot.id,
      version: pilotTest.version,
      revision: 0,
    };
    assert.equal((await cmdb(a, service, pilotCommand)).status, 403);
    assert.equal((await cmdb(b, owner, pilotCommand)).status, 403);
    const concurrentPages = await Promise.all([
      cmdb(a, owner, pilotCommand),
      cmdb(a, owner, pilotCommand),
    ]);
    assert.deepEqual(concurrentPages.map((r) => r.status).sort(), [201, 409]);
    const accepted = await concurrentPages.find((r) => r.status === 201).json();
    const pilotComplete = await createChild({
      ...pilotCommand,
      revision: accepted.revision,
    });
    assert.ok(pilotComplete.last_success);
    const pilotBefore = await (await cmdb(a, owner)).json();
    assert.equal(
      pilotBefore.sync.find((row) => row.id === pilot.id).resources,
      2,
    );
    assert.ok(
      !pilotBefore.services.some(
        (row) => row.project_id === importedProject.id,
      ),
    );
    const pilotRevoked = await createChild({
      kind: "integration",
      action: "revoke",
      id: pilot.id,
      version: pilotTest.version,
    });
    assert.equal(pilotRevoked.state, "revoked");
    assert.equal(
      (
        await cmdb(a, owner, {
          ...pilotCommand,
          revision: pilotComplete.revision,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await cmdb(a, owner, {
          ...pilotCommand,
          version: pilotRevoked.version,
          revision: 0,
        })
      ).status,
      409,
    );
    const pilotAfter = await (await cmdb(a, owner)).json();
    assert.ok(!pilotAfter.sync.some((row) => row.id === pilot.id));
    assert.ok(
      pilotAfter.onboarding.some(
        (row) =>
          row.id === pilot.id &&
          row.state === "revoked" &&
          row.health === "unknown",
      ),
    );
    const serviceBody = {
      kind: "service",
      action: "create",
      projectId: record.id,
      environmentId: env.id,
      ownerId: null,
      labels: [],
    };
    const firstService = await createChild({
      ...serviceBody,
      slug: "cmdb-api",
      name: "API",
    });
    const secondService = await createChild({
      ...serviceBody,
      slug: "cmdb-db",
      name: "DB",
    });
    const edge = {
      kind: "dependency",
      action: "create",
      projectId: record.id,
      sourceId: firstService.id,
      targetId: secondService.id,
    };
    const edges = await Promise.all([
      cmdb(a, owner, edge),
      cmdb(a, owner, {
        ...edge,
        sourceId: secondService.id,
        targetId: firstService.id,
      }),
    ]);
    assert.deepEqual(edges.map((r) => r.status).sort(), [201, 400]);
    const update = {
      kind: "project",
      action: "update",
      id: record.id,
      version: record.version,
      name: "Updated",
      ownerId: null,
      labels: [],
    };
    const concurrent = await Promise.all([
      cmdb(a, owner, update),
      cmdb(a, owner, update),
    ]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
      (
        await cmdb(a, owner, {
          kind: "project",
          action: "archive",
          id: record.id,
          version: record.version + 1,
        })
      ).status,
      201,
    );
    assert.equal((await get(a, record.id, owner)).status, 404);
    const inventory = await (await cmdb(a, owner)).json();
    assert.ok(!inventory.projects.some((row) => row.id === record.id));
    assert.ok(!inventory.environments.some((row) => row.id === env.id));
    assert.ok(!inventory.services.some((row) => row.id === firstService.id));
    assert.ok(
      !inventory.dependencies.some((row) => row.project_id === record.id),
    );
    assert.equal(
      (
        await cmdb(a, owner, {
          ...serviceBody,
          slug: "archived",
          name: "Archived",
        })
      ).status,
      409,
    );
    const version = (await (await get(a, p, owner)).json()).version;
    const body = { name: "RBAC owner update", version };
    assert.equal((await patch(a, p, reader, body)).status, 403);
    assert.equal((await patch(b, p, owner, body)).status, 403);
    assert.equal((await patch(a, p, service, body)).status, 403);
    assert.equal(
      (await patch(a, p, { ...owner, Origin: "https://evil.example" }, body))
        .status,
      403,
    );
    assert.equal(
      (await patch(a, p, owner, { ...body, role: "owner" })).status,
      400,
    );
    assert.equal((await patch(a, p, owner, body)).status, 200);
    assert.equal((await patch(a, p, owner, body)).status, 409);
    assert.equal((await (await get(a, p, reader)).json()).name, body.name);
    const secondOwner = await session("owner-two-fixture");
    const emergency =
      url(a, p) + "/emergency/70000000-0000-0000-0000-000000000001/approve";
    const approve = (headers) =>
      fetch(emergency, {
        method: "POST",
        headers: { Origin: "https://app.example", ...headers },
      });
    const latest = (await (await get(a, p, owner)).json()).version;
    const elevated = { name: "Emergency update", version: latest };
    assert.equal((await approve(reader)).status, 403);
    assert.equal((await approve(owner)).status, 201);
    assert.equal((await approve(owner)).status, 403);
    assert.equal((await patch(a, p, reader, elevated)).status, 403);
    assert.equal((await approve(secondOwner)).status, 201);
    assert.equal((await patch(a, p, reader, elevated)).status, 200);
    assert.equal((await patch(a, p2, reader, elevated)).status, 403);
    const auditor = await session("auditor-fixture");
    const audit = (tenant, headers, limit = "100") =>
      fetch(root + tenant + "/audit/export?limit=" + limit, { headers });
    assert.equal((await audit(a, owner)).status, 403);
    assert.equal((await audit(a, service)).status, 403);
    assert.equal((await audit(b, auditor)).status, 403);
    assert.equal((await audit(a, auditor, "101")).status, 400);
    const response = await audit(a, auditor);
    assert.equal(response.status, 200);
    const exported = await response.json();
    assert.ok(exported.events.some((e) => e.action === "project.updated"));
    assert.ok(
      exported.events.some(
        (e) =>
          e.action === "catalog.template_imported" &&
          e.resource_id === importedProject.id,
      ),
    );
    for (const action of [
      "integration.create",
      "integration.test",
      "integration.modify",
      "integration.revoke",
    ])
      assert.ok(exported.events.some((e) => e.action === action));
    assert.ok(exported.events.some((e) => e.action === "emergency.approved"));
    assert.ok(exported.events.some((e) => e.actor_kind === "service"));
    assert.ok(exported.events.some((e) => e.event_result === "denied"));
    assert.ok(exported.events.every((e) => e.integrity_ok));
    const page = await (await audit(a, auditor, "2")).json();
    assert.ok(page.nextCursor);
    const next = await (
      await fetch(
        root + a + "/audit/export?limit=2&before=" + page.nextCursor,
        { headers: auditor },
      )
    ).json();
    assert.ok(next.events.length > 0);
    assert.ok(
      next.events.every((e) => !page.events.some((p) => p.id === e.id)),
    );
    assert.ok(!JSON.stringify(exported).includes("synthetic-fixture"));
    assert.ok(!JSON.stringify(exported).includes(process.env.RBAC_TOKEN));
    // Real Redis: one claimant wins, global revocation prevents stale refresh and login.
    const registry = store.registry();
    const synthetic = {
      identity: {
        issuer: process.env.OIDC_ISSUER,
        subject: "race-fixture",
        expiresAt: Math.floor(Date.now() / 1000) + 120,
        acr: "2",
      },
      refreshToken: "synthetic",
    };
    const first = await registry.create(synthetic),
      second = await registry.create(synthetic);
    const claims = await Promise.allSettled([
      registry.claimRefresh(first.id),
      registry.claimRefresh(first.id),
    ]);
    assert.equal(claims.filter((c) => c.status === "fulfilled").length, 1);
    const claim = claims.find((c) => c.status === "fulfilled").value;
    assert.equal((await registry.list(second.id)).activeSessions, 2);
    assert.equal((await registry.revokeAll(second.id)).sessions.length, 2);
    await assert.rejects(registry.read(first.id));
    await assert.rejects(
      registry.create(synthetic, claim.startedAt, first.id, claim.encrypted),
    );
    await assert.rejects(registry.create(synthetic, claim.startedAt));
  } finally {
    store.onApplicationShutdown();
    app.kill("SIGTERM");
    await new Promise((r) => app.once("exit", r));
  }
});
