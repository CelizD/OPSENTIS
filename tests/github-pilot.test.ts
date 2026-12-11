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
