import { createPool } from "@opsentis/db";
import { dependencyUrl, sandboxConfig } from "@opsentis/config";
import {
  configuredTenants,
  syncTenant,
} from "./authorization/scheduled-sync.js";
import { setTimeout as sleep } from "node:timers/promises";

async function main() {
  sandboxConfig(process.env);
  const tenants = configuredTenants(process.env.SYNC_TENANT_IDS);
  const pool = createPool(dependencyUrl(process.env, "DATABASE_URL"), 1);
  let closing = false;
  const stop = () => {
    closing = true;
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  const once = process.argv.includes("--once");
  try {
    do {
      for (const tenant of tenants) {
        if (closing) break;
        try {
          const event = await syncTenant(pool, tenant);
          if (event === "failure" && once) process.exitCode = 1;
          if (event !== "idle")
            console.log(
              JSON.stringify({ component: "sync", event, simulated: true }),
            );
        } catch {
          console.error(
            JSON.stringify({
              component: "sync",
              event: "failed",
              simulated: true,
            }),
          );
          if (once) process.exitCode = 1;
        }
      }
      if (!once && !closing) await sleep(1000);
    } while (!once && !closing);
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error('{"component":"sync","event":"startup_failed"}');
  process.exitCode = 1;
});
