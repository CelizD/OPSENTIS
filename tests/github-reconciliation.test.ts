import { describe, expect, it } from "vitest";
import { validateGitHubObservation } from "../apps/api/src/authorization/github-reconciliation.js";

const now = Date.parse("2026-12-13T19:00:00.000Z");
const observation = {
  provider: "github-app",
  repositoryId: 1490676404,
  scope: "metadata:read",
  observedAt: new Date(now).toISOString(),
  tokenRevoked: true,
  simulated: false,
};

describe("GitHub pilot observation boundary", () => {
  it("accepts only the fixed metadata and confirmed revocation", () => {
    expect(validateGitHubObservation(observation, false, now)).toBe(
      observation.observedAt,
    );
  });
  it.each([
    { repositoryId: 1 },
    { scope: "metadata:write" },
    { scope: "contents:read" },
    { tokenRevoked: false },
    { simulated: true },
    { provider: "another" },
    { tenantId: "untrusted" },
    { token: "unexpected" },
    { observedAt: "invalid" },
    { observedAt: new Date(now - 600001).toISOString() },
    { observedAt: new Date(now + 5001).toISOString() },
  ])("denies unexpected observation fields %j", (patch) => {
    expect(() =>
      validateGitHubObservation({ ...observation, ...patch }, false, now),
    ).toThrow();
  });
  it("requires separate synthetic bindings", () => {
    expect(() => validateGitHubObservation(observation, true, now)).toThrow();
    expect(
      validateGitHubObservation({ ...observation, simulated: true }, true, now),
    ).toBe(observation.observedAt);
  });
});
