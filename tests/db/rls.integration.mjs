import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPool,
  withTenantTransaction,
} from "../../packages/db/dist/index.js";

const a = "10000000-0000-0000-0000-000000000001";
const b = "10000000-0000-0000-0000-000000000002";
const project = "20000000-0000-0000-0000-000000000001";
const environment = "30000000-0000-0000-0000-000000000001";
const catalog = [
  "organizations",
  "memberships",
  "projects",
  "environments",
  "services",
];
const writable = [
  ["projects", "tenant_id,slug,name", "$1,'cross','Cross'"],
  ["environments", "tenant_id,project_id,slug", "$1,$2,'cross'"],
  [
    "services",
    "tenant_id,project_id,environment_id,slug,name",
    "$1,$2,$3,'cross','Cross'",
  ],
];
const forbidden = { code: "42501" };

test("F02.02: real login, RLS CRUD, tenant context, reuse and role boundaries", async () => {
  for (const key of ["DATABASE_URL", "WORKER_TEST_URL", "MIGRATION_TEST_URL"]) {
    assert.ok(process.env[key], key);
  }
  const api = createPool(process.env.DATABASE_URL, 1);
  const worker = createPool(process.env.WORKER_TEST_URL, 1);
  const migration = createPool(process.env.MIGRATION_TEST_URL, 1);
  try {
    assert.equal(
      (await api.query("SELECT current_user AS role")).rows[0].role,
      "opsentis_api",
    );
    assert.equal(
      (await worker.query("SELECT current_user AS role")).rows[0].role,
      "opsentis_worker",
    );
    assert.equal(
      (await migration.query("SELECT current_user AS role")).rows[0].role,
      "opsentis_migrator",
    );
    for (const table of catalog) {
      assert.equal(
        (await api.query(`SELECT * FROM opsentis.${table}`)).rowCount,
        0,
      );
      await withTenantTransaction(api, a, async (c) => {
        const rows = await c.query(
          `SELECT ${table === "organizations" ? "id" : "tenant_id"} AS tenant FROM opsentis.${table}`,
        );
        assert.deepEqual(rows.rows, [{ tenant: a }]);
      });
      await withTenantTransaction(api, b, async (c) => {
        const rows = await c.query(
          `SELECT ${table === "organizations" ? "id" : "tenant_id"} AS tenant FROM opsentis.${table}`,
        );
        assert.deepEqual(rows.rows, [{ tenant: b }]);
      });
    }
    const pid = (await api.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    for (const [table, columns, values] of writable) {
      const params =
        table === "projects"
          ? [b]
          : table === "environments"
            ? [b, project]
            : [b, project, environment];
      await assert.rejects(
        withTenantTransaction(api, a, (c) =>
          c.query(
            `INSERT INTO opsentis.${table}(${columns}) VALUES(${values})`,
            params,
          ),
        ),
        forbidden,
      );
      await withTenantTransaction(api, a, async (c) => {
        assert.equal(
          (
            await c.query(
              `UPDATE opsentis.${table} SET slug='cross' WHERE tenant_id=$1`,
              [b],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await c.query(`DELETE FROM opsentis.${table} WHERE tenant_id=$1`, [
              b,
            ])
          ).rowCount,
          0,
        );
      });
      // A fresh row without dependent children isolates the WITH CHECK from FK failures.
      await assert.rejects(
        withTenantTransaction(api, a, async (c) => {
          const own = [a, ...params.slice(1)];
          await c.query(
            `INSERT INTO opsentis.${table}(${columns}) VALUES(${values})`,
            own,
          );
          await c.query(
            `UPDATE opsentis.${table} SET tenant_id=$1 WHERE slug='cross'`,
            [b],
          );
        }),
        forbidden,
      );
      await withTenantTransaction(api, a, async (c) => {
        const own = [a, ...params.slice(1)];
        assert.equal(
          (
            await c.query(
              `INSERT INTO opsentis.${table}(${columns}) VALUES(${values})`,
              own,
            )
          ).rowCount,
          1,
        );
        assert.equal(
          (
            await c.query(
              `UPDATE opsentis.${table} SET slug='own-edit' WHERE slug='cross'`,
            )
          ).rowCount,
          1,
        );
        assert.equal(
          (await c.query(`DELETE FROM opsentis.${table} WHERE slug='own-edit'`))
            .rowCount,
          1,
        );
      });
      assert.equal(
        (await api.query(`SELECT * FROM opsentis.${table}`)).rowCount,
        0,
      );
    }
    await assert.rejects(
      withTenantTransaction(api, a, (c) =>
        c.query("DELETE FROM opsentis.memberships"),
      ),
      forbidden,
    );
    await assert.rejects(
      withTenantTransaction(api, a, (c) =>
        c.query("DELETE FROM opsentis.organizations"),
      ),
      forbidden,
    );
    await assert.rejects(
      withTenantTransaction(api, "invalid", async () => {}),
      /Invalid tenant UUID/,
    );
    await assert.rejects(
      withTenantTransaction(api, a, async (c) => {
        await c.query(
          "INSERT INTO opsentis.projects(tenant_id,slug,name) VALUES($1,'rollback','Rollback')",
          [a],
        );
        throw new Error("rollback fixture");
      }),
      /rollback fixture/,
    );
    await withTenantTransaction(api, b, async (c) => {
      assert.equal(
        (await c.query("SELECT pg_backend_pid() AS pid")).rows[0].pid,
        pid,
      );
      assert.deepEqual(
        (await c.query("SELECT tenant_id FROM opsentis.projects")).rows,
        [{ tenant_id: b }],
      );
    });
    await withTenantTransaction(api, a, async (c) => {
      assert.equal(
        (
          await c.query(
            "SELECT count(*)::int AS n FROM opsentis.projects WHERE slug='rollback'",
          )
        ).rows[0].n,
        0,
      );
    });
    assert.equal(
      (await api.query("SELECT opsentis.current_tenant() AS tenant")).rows[0]
        .tenant,
      null,
    );
    assert.equal(
      (await api.query("SELECT * FROM opsentis.projects")).rowCount,
      0,
    );
    await assert.rejects(api.query("SET ROLE opsentis_migrator"), forbidden);
    await assert.rejects(
      api.query("ALTER TABLE opsentis.projects DISABLE ROW LEVEL SECURITY"),
      forbidden,
    );
    await assert.rejects(
      api.query("SELECT * FROM opsentis_migrations.applied"),
      forbidden,
    );
    await withTenantTransaction(worker, a, async (c) => {
      assert.deepEqual(
        (await c.query("SELECT tenant_id FROM opsentis.projects")).rows,
        [{ tenant_id: a }],
      );
    });
    assert.equal(
      (await worker.query("SELECT * FROM opsentis.projects")).rowCount,
      0,
    );
    await assert.rejects(
      withTenantTransaction(worker, a, (c) =>
        c.query("DELETE FROM opsentis.projects"),
      ),
      forbidden,
    );
    await assert.rejects(
      withTenantTransaction(worker, a, (c) =>
        c.query("SELECT * FROM opsentis.memberships"),
      ),
      forbidden,
    );
    await assert.rejects(worker.query("SET ROLE opsentis_api"), forbidden);
    assert.equal(
      (await migration.query("SELECT * FROM opsentis.projects")).rowCount,
      0,
    );
    assert.equal(
      (
        await migration.query(
          "SELECT count(*)::int AS n FROM opsentis_migrations.applied",
        )
      ).rows[0].n,
      12,
    );
  } finally {
    await Promise.all([api.end(), worker.end(), migration.end()]);
  }
});
