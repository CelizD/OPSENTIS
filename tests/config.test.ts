import { describe, expect, it } from "vitest";
import { sandboxConfig, dependencyUrl } from "../packages/config/src/index.js";
import { initialServiceState } from "../packages/domain/src/index.js";
import { simulatedConnector } from "../packages/integrations/src/index.js";
describe("sandbox contracts", () => {
  it("fails closed outside sandbox", () => {
    expect(() => sandboxConfig({ OPSENTIS_MODE: "production" })).toThrow();
    expect(() => sandboxConfig({})).toThrow();
  });
  it("validates bounds", () => {
    expect(sandboxConfig({ OPSENTIS_MODE: "sandbox" }).apiPort).toBe(3001);
    for (const value of ["0", "65536", "NaN", "1.5", " 3001"])
      expect(() =>
        sandboxConfig({ OPSENTIS_MODE: "sandbox", API_PORT: value }),
      ).toThrow();
  });
  it("validates URLs without leaking values", () => {
    expect(
      dependencyUrl({ REDIS_URL: "redis://localhost:6379" }, "REDIS_URL"),
    ).toContain("redis:");
    expect(() =>
      dependencyUrl({ REDIS_URL: "http://secret@example.test" }, "REDIS_URL"),
    ).toThrow("REDIS_URL invalid");
  });
  it("does not assume health or integration", async () => {
    expect(initialServiceState()).toBe("unknown");
    expect(await simulatedConnector.check()).toEqual({
      status: "unknown",
      simulated: true,
    });
  });
});
