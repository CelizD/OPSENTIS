import assert from "node:assert/strict";
import { createGitHubPilot } from "../../packages/integrations/dist/index.js";

const pilot = createGitHubPilot();
const evidence = await pilot.discover();
assert.equal(evidence.simulated, false);
assert.equal(evidence.health, "unknown");
console.log(JSON.stringify(evidence));
pilot.revoke();
await assert.rejects(pilot.sync(), { code: "disconnected" });
console.log(
  "Local revocation blocks subsequent operation; no remote credential exists.",
);
