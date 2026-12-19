import { describe, expect, it, vi } from "vitest";
import { createGitHubPilot } from "../packages/integrations/src/index.js";

const valid = {
  id: 1490676404,
  full_name: "CelizD/OPSENTIS",
  private: false,
  description: "sensitive",
};
describe("GitHub public pilot", () => {
  it("uses only fixed read-only endpoint, projects minimal evidence, blocks after revoke", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify(valid)),
    );
    const pilot = createGitHubPilot(fetcher);
    const evidence = await pilot.discover();
    expect(evidence).toMatchObject({
      repositoryId: valid.id,
      simulated: false,
      health: "unknown",
    });
    expect(JSON.stringify(evidence)).not.toContain("sensitive");
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.github.com/repos/CelizD/OPSENTIS",
      expect.objectContaining({
        method: "GET",
        redirect: "error",
        credentials: "omit",
      }),
    );
    expect(fetcher.mock.calls[0]?.[1]?.headers).not.toHaveProperty(
      "authorization",
    );
    pilot.revoke();
    await expect(pilot.sync()).rejects.toMatchObject({ code: "disconnected" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each([
    { ...valid, private: true },
    { ...valid, id: 1 },
    { ...valid, full_name: "other/repo" },
    null,
  ])("rejects unexpected identity or private resource", async (data) => {
    const pilot = createGitHubPilot(
      async () => new Response(JSON.stringify(data)),
    );
    await expect(pilot.discover()).rejects.toMatchObject({
      code: "unavailable",
    });
  });
  it("stops after rate limit and does not retry", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 429 }),
    );
    const pilot = createGitHubPilot(fetcher);
    await expect(pilot.discover()).rejects.toMatchObject({
      code: "rate_limited",
    });
    await expect(pilot.sync()).rejects.toMatchObject({ code: "rate_limited" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("uses the runner token for one bounded retry without including it in evidence", async () => {
    const token = "ghs_test_only";
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { "retry-after": "0" } }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(valid)));
    const pilot = createGitHubPilot(fetcher, { runnerToken: token });
    const started = Date.now();
    const evidence = await pilot.discover();
    expect(Date.now() - started).toBeGreaterThanOrEqual(950);
    expect(evidence.status).toBe(200);
    expect(JSON.stringify(evidence)).not.toContain(token);
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetcher.mock.calls) {
      expect(url).toBe("https://api.github.com/repos/CelizD/OPSENTIS");
      expect(init).toMatchObject({
        method: "GET",
        redirect: "error",
        credentials: "omit",
        headers: { authorization: "Bearer " + token },
      });
    }
  });
  it.each([
    () => ({
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": String(Math.floor(Date.now() / 1000)),
    }),
    () => ({ "retry-after": new Date().toUTCString() }),
  ])(
    "accepts an elapsed provider reset or HTTP-date with safety margin",
    async (headers) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(null, { status: 403, headers: headers() }),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify(valid)));
      const pilot = createGitHubPilot(fetcher, {
        runnerToken: "ghs_test_only",
      });
      await expect(pilot.discover()).resolves.toMatchObject({ status: 200 });
      expect(fetcher).toHaveBeenCalledTimes(2);
    },
  );
  it.each([
    {},
    { "retry-after": "120" },
    { "retry-after": "-1" },
    { "retry-after": "0", "x-ratelimit-remaining": "0" },
    {
      "retry-after": "0",
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": "9999999999",
    },
  ])(
    "fails closed on missing, invalid or long limit deadlines",
    async (headers) => {
      const fetcher = vi.fn<typeof fetch>(
        async () => new Response(null, { status: 403, headers }),
      );
      const pilot = createGitHubPilot(fetcher, {
        runnerToken: "ghs_test_only",
      });
      await expect(pilot.discover()).rejects.toMatchObject({
        code: "rate_limited",
      });
      await expect(pilot.sync()).rejects.toMatchObject({
        code: "rate_limited",
      });
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );
  it("stops after a second limit response even when retry is allowed", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(null, { status: 429, headers: { "retry-after": "0" } }),
    );
    const pilot = createGitHubPilot(fetcher, { runnerToken: "ghs_test_only" });
    await expect(pilot.discover()).rejects.toMatchObject({
      code: "rate_limited",
    });
    await expect(pilot.sync()).rejects.toMatchObject({ code: "rate_limited" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("cancels a pending retry on local revocation", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(null, { status: 429, headers: { "retry-after": "60" } }),
    );
    const pilot = createGitHubPilot(fetcher, { runnerToken: "ghs_test_only" });
    const pending = expect(pilot.discover()).rejects.toMatchObject({
      code: "disconnected",
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    pilot.revoke();
    await pending;
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("never switches to anonymous access on invalid token", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 401 }),
    );
    const pilot = createGitHubPilot(fetcher, { runnerToken: "ghs_test_only" });
    await expect(pilot.discover()).rejects.toMatchObject({
      code: "credential_expired",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(() =>
      createGitHubPilot(fetcher, { runnerToken: "bad token" }),
    ).toThrow("credential_expired");
  });
  it("rejects oversized and malformed responses or network failures", async () => {
    for (const fetcher of [
      async () => new Response("a".repeat(65537)),
      async () => new Response("invalid"),
      async () => {
        throw new Error("sensitive");
      },
    ]) {
      await expect(createGitHubPilot(fetcher).discover()).rejects.toMatchObject(
        { code: "unavailable", message: "unavailable" },
      );
    }
  });
});
