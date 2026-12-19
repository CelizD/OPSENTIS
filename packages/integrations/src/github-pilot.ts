import { setTimeout as sleep } from "node:timers/promises";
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

// Retry only with a valid provider deadline. Never guess at a missing reset.
function retryDelay(headers: Headers, now: number): number | undefined {
  const retry = headers.get("retry-after");
  let delay = 0;
  if (retry !== null) {
    const deadline = /^\d+$/.test(retry)
      ? now + Number(retry) * 1000
      : /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(
            retry,
          )
        ? Date.parse(retry)
        : NaN;
    if (!Number.isFinite(deadline)) return undefined;
    delay = Math.max(0, deadline - now);
  }
  if (headers.get("x-ratelimit-remaining") === "0") {
    const reset = headers.get("x-ratelimit-reset");
    if (!reset || !/^\d+$/.test(reset)) return undefined;
    const deadline = Number(reset) * 1000;
    if (!Number.isFinite(deadline)) return undefined;
    delay = Math.max(delay, deadline - now);
  } else if (retry === null) return undefined;
  // Allow for clock skew and make the retry strictly after the deadline.
  return delay + 1000;
}

/** Standalone public metadata pilot. Deliberately not registered in tenant API. */
export function createGitHubPilot(
  transport: typeof fetch = fetch,
  options: Readonly<{ runnerToken?: string }> = {},
) {
  const token = options.runnerToken;
  if (token !== undefined && !/^[A-Za-z0-9_]+$/.test(token))
    throw new ConnectorError("credential_expired");
  let revoked = false;
  let active: AbortController | undefined;
  let limited = false;
  async function discover(): Promise<GitHubPilotEvidence> {
    if (revoked) throw new ConnectorError("disconnected");
    if (limited) throw new ConnectorError("rate_limited");
    if (active) throw new ConnectorError("circuit_open");
    const controller = new AbortController();
    active = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        timer = setTimeout(() => controller.abort(), 15000);
        const response = await transport(endpoint, {
          method: "GET",
          redirect: "error",
          credentials: "omit",
          headers: {
            accept: "application/vnd.github+json",
            "user-agent": "OPSENTIS-sandbox-pilot",
            ...(token ? { authorization: "Bearer " + token } : {}),
          },
          signal: controller.signal,
        });
        if (response.status === 403 || response.status === 429) {
          const delay = retryDelay(response.headers, Date.now());
          limited = true;
          await response.body?.cancel();
          if (controller.signal.aborted) throw new ConnectorError("timeout");
          clearTimeout(timer);
          // One bounded retry, only for the ephemeral runner credential.
          // Without a valid deadline (including a plain forbidden response),
          // stop; never immediately retry or switch to anonymous credentials.
          if (token && attempt === 0 && delay !== undefined && delay <= 61000) {
            await sleep(delay, undefined, { signal: controller.signal });
            limited = false;
            continue;
          }
          throw new ConnectorError("rate_limited");
        }
        if (response.status === 401) {
          await response.body?.cancel();
          throw new ConnectorError("credential_expired");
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
      }
      throw new ConnectorError("rate_limited");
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
