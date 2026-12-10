import { expect, it } from "vitest";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
it("collector starts, emits heartbeat and stops without provider credentials", async () => {
  const proc = spawn(process.execPath, ["apps/collector/dist/main.js"], {
    env: {
      ...process.env,
      OPSENTIS_MODE: "sandbox",
      COLLECTOR_INTERVAL_MS: "100",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  proc.stdout.on("data", (b) => (out += b.toString()));
  const done = new Promise<number | null>((r) => proc.once("exit", r));
  try {
    for (let i = 0; i < 30 && !out.includes("simulated_heartbeat"); i++)
      await delay(50);
    expect(out).toContain("simulated_heartbeat");
    proc.kill("SIGTERM");
    expect(await done).toBe(0);
    expect(out).toContain("stopped");
  } finally {
    if (proc.exitCode === null) proc.kill("SIGKILL");
  }
});
it("collector fails closed on invalid mode", async () => {
  const proc = spawn(process.execPath, ["apps/collector/dist/main.js"], {
    env: { ...process.env, OPSENTIS_MODE: "production" },
  });
  expect(await new Promise((r) => proc.once("exit", r))).toBe(1);
});
it("API distinguishes liveness from failed dependencies", async () => {
  const proc = spawn(process.execPath, ["apps/api/dist/main.js"], {
    env: {
      ...process.env,
      OPSENTIS_MODE: "sandbox",
      API_PORT: "19301",
      DATABASE_URL: "postgresql://local:local@127.0.0.1:1/test",
      REDIS_URL: "redis://127.0.0.1:1",
    },
    stdio: "ignore",
  });
  try {
    let live: Response | undefined;
    for (let i = 0; i < 60; i++) {
      try {
        live = await fetch("http://127.0.0.1:19301/health/live");
        break;
      } catch {
        await delay(100);
      }
    }
    expect(live?.status).toBe(200);
    expect((await fetch("http://127.0.0.1:19301/health/ready")).status).toBe(
      503,
    );
    expect((await fetch("http://127.0.0.1:19301/unknown")).status).toBe(404);
  } finally {
    proc.kill("SIGTERM");
  }
}, 12000);
