import { createPool } from "@opsentis/db";
import { dependencyUrl, sandboxConfig } from "@opsentis/config";
import { reconcileGitHub } from "./authorization/github-reconciliation.js";

async function main() {
  sandboxConfig(process.env);
  const mode = process.env.GITHUB_PILOT_MODE;
  if (mode !== "real" && mode !== "synthetic")
    throw new Error("Pilot mode missing");
  const tenant = process.env.GITHUB_PILOT_TENANT_ID;
  const binding = process.env.GITHUB_PILOT_BINDING_ID;
  if (!tenant || !binding) throw new Error("Pilot binding missing");
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input) > 1024)
      throw new Error("Observation exceeds limit");
  }
  const pool = createPool(dependencyUrl(process.env, "DATABASE_URL"), 1);
  try {
    const event = await reconcileGitHub(
      pool,
      tenant,
      binding,
      JSON.parse(input),
      mode === "synthetic",
    );
    console.log(
      JSON.stringify({
        component: "github-pilot-reconciliation",
        event,
        simulated: mode === "synthetic",
      }),
    );
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "GitHub pilot reconciliation refused; no observation published",
  );
  process.exitCode = 1;
});
