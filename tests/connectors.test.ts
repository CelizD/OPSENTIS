import { describe, expect, it } from "vitest";
import {
  createSimulatedConnector,
  sandboxConnector,
  type Scenario,
} from "../packages/integrations/src/index.js";

describe.each([
  ["sandbox", sandboxConnector],
  ["simulated", createSimulatedConnector],
] as const)("%s connector contract", (_, factory) => {
  it("advertises no egress, discovers pages, syncs and reports unknown", async () => {
    const c = factory();
    expect(c.capabilities()).toMatchObject({
      externalNetwork: false,
      readOnly: true,
    });
    expect(await c.check()).toEqual({ status: "unknown", simulated: true });
    const first = await c.discover();
    expect(first.resources).toHaveLength(1);
    expect(first.nextCursor).toBe("page-2");
    expect(await c.sync(first.nextCursor!)).toMatchObject({
      resources: [{ id: "fixture-service" }],
      nextCursor: null,
      simulated: true,
    });
    await expect(c.discover("invalid")).rejects.toMatchObject({
      code: "invalid_cursor",
    });
  });
  it("redacts all input and disconnects independently, idempotently", async () => {
    const c = factory();
    expect(
      c.redact({ authorization: "sensitive", nested: { token: "sensitive" } }),
    ).toEqual({ redacted: true });
    await c.revoke();
    await c.revoke();
    await expect(c.check()).rejects.toMatchObject({ code: "disconnected" });
    expect(await factory().check()).toMatchObject({ status: "unknown" });
  });
});
describe("failure handling", () => {
  it.each([
    ["429", "rate_limited"],
    ["500", "unavailable"],
    ["expired", "credential_expired"],
    ["offline", "disconnected"],
  ] as const)("maps %s to safe code", async (scenario, code) => {
    await expect(
      createSimulatedConnector(() => scenario).check(),
    ).rejects.toMatchObject({ code, message: code });
  });
  it("times out, opens circuit and recovers after cooldown", async () => {
    let scenario: Scenario = "slow",
      time = 100;
    const c = createSimulatedConnector(() => scenario, {
      timeoutMs: 10,
      failureThreshold: 1,
      cooldownMs: 50,
      now: () => time,
    });
    await expect(c.check()).rejects.toMatchObject({ code: "timeout" });
    await expect(c.check()).rejects.toMatchObject({ code: "circuit_open" });
    time = 150;
    scenario = "ok";
    expect(await c.check()).toMatchObject({ status: "unknown" });
  });
  it("blocks concurrent attempts and cancels a pending request on revoke", async () => {
    const c = createSimulatedConnector(() => "slow", { timeoutMs: 500 });
    const pending = c.check();
    await expect(c.check()).rejects.toMatchObject({ code: "circuit_open" });
    const assertion = expect(pending).rejects.toMatchObject({
      code: "timeout",
    });
    await c.revoke();
    await assertion;
    await expect(c.sync()).rejects.toMatchObject({ code: "disconnected" });
  });
});

it("simulates a completed snapshot with a removed resource", async () => {
  const connector = createSimulatedConnector(() => "ok", {}, "project-only");
  expect(await connector.sync()).toMatchObject({
    resources: [{ id: "fixture-project" }],
    nextCursor: null,
    simulated: true,
  });
  await expect(connector.sync("page-2")).rejects.toMatchObject({
    code: "invalid_cursor",
  });
});
