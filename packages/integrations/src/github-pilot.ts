import { ConnectorError } from "./index.js";

const endpoint = "https://api.github.com/repos/CelizD/OPSENTIS";
export const githubPilotRepository = "CelizD/OPSENTIS";
const repositoryId = 1490676404;

export type GitHubPilotEvidence = Readonly<{
  provider: "github";
  repository: typeof githubPilotRepository;
  repositoryId: number;
  simulated: false;
  health: "unknown";
  observedAt: string;
  request: "GET https://api.github.com/repos/CelizD/OPSENTIS";
  status: 200;
}>;

/** Standalone public metadata pilot. Deliberately not registered in tenant API. */
export function createGitHubPilot(transport: typeof fetch = fetch) {
  let revoked = false;
  let active: AbortController | undefined;
  let limited = false;
  async function discover(): Promise<GitHubPilotEvidence> {
    if (revoked) throw new ConnectorError("disconnected");
    if (limited) throw new ConnectorError("rate_limited");
    if (active) throw new ConnectorError("circuit_open");
    const controller = new AbortController();
    active = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await transport(endpoint, {
        method: "GET",
        redirect: "error",
        credentials: "omit",
        headers: {
          accept: "application/vnd.github+json",
          "user-agent": "OPSENTIS-sandbox-pilot",
        },
        signal: controller.signal,
      });
      if (response.status === 403 || response.status === 429) {
        limited = true;
        await response.body?.cancel();
        throw new ConnectorError("rate_limited");
      }
      if (response.status !== 200 || !response.body) {
        await response.body?.cancel();
        throw new ConnectorError("unavailable");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let body = "";
      let size = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > 65536) throw new ConnectorError("unavailable");
          body += decoder.decode(chunk.value, { stream: true });
        }
        body += decoder.decode();
      } finally {
        await reader.cancel();
      }
      const data = JSON.parse(body);
      if (revoked) throw new ConnectorError("disconnected");
      if (controller.signal.aborted) throw new ConnectorError("timeout");
      if (
        data?.id !== repositoryId ||
        data?.full_name !== githubPilotRepository ||
        data?.private !== false
      )
        throw new ConnectorError("unavailable");
      return Object.freeze({
        provider: "github",
        repository: githubPilotRepository,
        repositoryId,
        simulated: false,
        health: "unknown",
        observedAt: new Date().toISOString(),
        request: "GET https://api.github.com/repos/CelizD/OPSENTIS",
        status: 200,
      });
    } catch (error) {
      if (revoked) throw new ConnectorError("disconnected");
      if (controller.signal.aborted) throw new ConnectorError("timeout");
      throw error instanceof ConnectorError
        ? error
        : new ConnectorError("unavailable");
    } finally {
      clearTimeout(timer);
      active = undefined;
    }
  }
  return {
    discover,
    sync: discover,
    revoke() {
      revoked = true;
      active?.abort();
    },
  };
}
