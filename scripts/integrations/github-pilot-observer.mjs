import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { runGitHubAppPilot } from "./github-app-pilot.mjs";
import { pathToFileURL } from "node:url";

const directory = "/app/var/github-pilot";
export function intervalMs(raw) {
  const seconds = Number(raw ?? "21600");
  if (!Number.isInteger(seconds) || seconds < 3600 || seconds > 86400)
    throw new Error("Invalid observer interval");
  return seconds * 1000;
}
async function run() {
  if (
    process.env.OPSENTIS_MODE !== "sandbox" ||
    process.env.HTTPS_PROXY !== "http://github-egress:8080" ||
    process.env.NO_PROXY ||
    !process.execArgv.includes("--use-env-proxy")
  )
    throw new Error("Observer requires isolated sandbox proxy");
  const interval = intervalMs(process.env.GITHUB_PILOT_INTERVAL_SECONDS);
  const path = "/run/secrets/github_pilot_key";
  const info = await stat(path);
  if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size > 16384)
    throw new Error("Invalid private key file");
  const key = await readFile(path, "utf8");
  const abort = new AbortController();
  process.on("SIGTERM", () => abort.abort());
  process.on("SIGINT", () => abort.abort());
  const once = process.argv.includes("--once");
  do {
    const tmp = directory + "/." + randomUUID();
    try {
      const observation = await runGitHubAppPilot({
        env: {
          OPSENTIS_GITHUB_APP_ID: process.env.OPSENTIS_GITHUB_APP_ID,
          OPSENTIS_GITHUB_INSTALLATION_ID:
            process.env.OPSENTIS_GITHUB_INSTALLATION_ID,
          OPSENTIS_GITHUB_PRIVATE_KEY: key,
        },
      });
      await writeFile(tmp, JSON.stringify(observation), {
        flag: "wx",
        mode: 0o600,
      });
      await rename(tmp, directory + "/latest.json");
      console.log(
        '{"component":"github-observer","event":"observation_ready"}',
      );
    } catch {
      console.error(
        '{"component":"github-observer","event":"observation_failed"}',
      );
      if (once) process.exitCode = 1;
    } finally {
      await rm(tmp, { force: true });
    }
    if (!once && !abort.signal.aborted)
      await sleep(interval, undefined, { signal: abort.signal }).catch(
        () => {},
      );
  } while (!once && !abort.signal.aborted);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(() => {
    console.error('{"component":"github-observer","event":"startup_failed"}');
    process.exitCode = 1;
  });
