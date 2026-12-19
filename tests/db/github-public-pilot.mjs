import assert from "node:assert/strict";
import { createGitHubPilot } from "../../packages/integrations/dist/index.js";

const runnerToken = process.env.OPSENTIS_PUBLIC_RUNNER_TOKEN;
if (process.env.GITHUB_ACTIONS === "true" && !runnerToken)
  throw new Error("Missing ephemeral public pilot runner token");
const pilot = createGitHubPilot(fetch, { runnerToken });
const evidence = await pilot.discover();
assert.equal(evidence.simulated, false);
assert.equal(evidence.health, "unknown");
console.log(
  JSON.stringify({
    ...evidence,
    authentication: runnerToken ? "github-actions-runner" : "anonymous",
  }),
);
pilot.revoke();
await assert.rejects(pilot.sync(), { code: "disconnected" });
console.log(
  "Local revocation blocks subsequent operation; any runner token expires independently.",
);
