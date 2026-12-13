import { open } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { createPool } from "@opsentis/db";
import { dependencyUrl, sandboxConfig } from "@opsentis/config";
import { reconcileGitHub } from "./authorization/github-reconciliation.js";
import { uuid } from "./authorization/policy.js";

const path = "/app/var/github-pilot/latest.json";

async function readObservation() {
  const file = await open(path, "r");
  try {
    const buf = Buffer.alloc(1025);
    const { bytesRead } = await file.read(buf, 0, buf.length, 0);
    if (bytesRead > 1024) throw new Error("Observation exceeds limit");
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    await file.close();
  }
}

async function main() {
  sandboxConfig(process.env);
  const tenant = process.env.GITHUB_PILOT_TENANT_ID;
  const binding = process.env.GITHUB_PILOT_BINDING_ID;
  const mode = process.env.GITHUB_PILOT_MODE;
  if (
    !uuid(tenant) ||
    !uuid(binding) ||
    (mode !== "real" && mode !== "synthetic")
  )
    throw new Error("Invalid pilot configuration");
  const pool = createPool(dependencyUrl(process.env, "DATABASE_URL"), 1);
  const abort = new AbortController();
  process.on("SIGTERM", () => abort.abort());
  process.on("SIGINT", () => abort.abort());
  const once = process.argv.includes("--once");
  let last: string | undefined;
  try {
    do {
      try {
        const input = await readObservation();
        if (input !== last) {
          const event = await reconcileGitHub(
            pool,
            tenant,
            binding,
            JSON.parse(input),
            mode === "synthetic",
          );
          last = input;
          console.log(
            JSON.stringify({
              component: "github-scheduled-import",
              event,
              simulated: mode === "synthetic",
            }),
          );
        }
      } catch {
        // Do not change the last published observation on missing, stale, invalid or unauthorized input.
        if (once) process.exitCode = 1;
        else
          console.error(
            '{"component":"github-scheduled-import","event":"observation_not_published"}',
          );
      }
      if (!once && !abort.signal.aborted)
        await sleep(10000, undefined, { signal: abort.signal }).catch(() => {});
    } while (!once && !abort.signal.aborted);
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    '{"component":"github-scheduled-import","event":"startup_failed"}',
  );
  process.exitCode = 1;
});
