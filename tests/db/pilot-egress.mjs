import { test } from "node:test";
import assert from "node:assert/strict";
import { networkInterfaces } from "node:os";
import {
  sandboxConnector,
  createSimulatedConnector,
} from "../../packages/integrations/dist/index.js";

test("sandbox pilot adapter lifecycle with container networking disabled", async () => {
  // CI runs this in Docker --network none. Fail closed if attached to a network.
  const interfaces = Object.values(networkInterfaces()).flat().filter(Boolean);
  assert.ok(interfaces.length > 0);
  assert.ok(interfaces.every((entry) => entry.internal));
  for (const factory of [sandboxConnector, createSimulatedConnector]) {
    const connector = factory();
    assert.equal(connector.capabilities().externalNetwork, false);
    assert.equal(connector.capabilities().readOnly, true);
    assert.deepEqual(await connector.check(), {
      status: "unknown",
      simulated: true,
    });
    const first = await connector.discover();
    assert.equal(first.simulated, true);
    assert.ok(first.nextCursor);
    const second = await connector.sync(first.nextCursor);
    assert.equal(second.nextCursor, null);
    assert.equal(second.simulated, true);
    assert.deepEqual(connector.redact({ token: "synthetic-fixture" }), {
      redacted: true,
    });
    await connector.revoke();
    await assert.rejects(connector.sync(), { code: "disconnected" });
  }
  console.log(
    "F04.06 isolated connector pilot: no external network interface; synthetic resources only",
  );
});
