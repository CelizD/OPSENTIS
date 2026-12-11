export type ConnectorMode = "sandbox" | "simulated";
export type FailureCode =
  | "rate_limited"
  | "unavailable"
  | "credential_expired"
  | "disconnected"
  | "timeout"
  | "circuit_open"
  | "invalid_cursor";

export class ConnectorError extends Error {
  constructor(readonly code: FailureCode) {
    super(code);
    this.name = "ConnectorError";
  }
}

export type Resource = Readonly<{ id: string; kind: "project" | "service" }>;
export type Discovery = Readonly<{
  resources: readonly Resource[];
  nextCursor: string | null;
  simulated: true;
}>;
export type Check = Readonly<{ status: "unknown"; simulated: true }>;
export type Capabilities = Readonly<{
  discover: true;
  check: true;
  sync: true;
  redact: true;
  revoke: true;
  externalNetwork: false;
  readOnly: true;
}>;

export interface Connector {
  readonly mode: ConnectorMode;
  capabilities(): Capabilities;
  discover(cursor?: string): Promise<Discovery>;
  check(): Promise<Check>;
  sync(cursor?: string): Promise<Discovery>;
  redact(input: unknown): Readonly<{ redacted: true }>;
  revoke(): Promise<void>;
}

type Adapter = {
  call(
    operation: "discover" | "check" | "sync",
    cursor: string | undefined,
    signal: AbortSignal,
  ): Promise<Discovery | Check>;
  revoke(): void;
};
export type Scenario = "ok" | "429" | "500" | "expired" | "offline" | "slow";

const capabilities: Capabilities = Object.freeze({
  discover: true,
  check: true,
  sync: true,
  redact: true,
  revoke: true,
  externalNetwork: false,
  readOnly: true,
});

const checkResult: Check = Object.freeze({
  status: "unknown",
  simulated: true,
});
const fixtures: readonly Resource[] = Object.freeze([
  Object.freeze({ id: "fixture-project", kind: "project" }),
  Object.freeze({ id: "fixture-service", kind: "service" }),
]);

function fixtureAdapter(
  scenario: () => Scenario,
  resources: readonly Resource[],
): Adapter {
  let revoked = false;
  return {
    async call(operation, cursor, signal) {
      if (revoked) throw new ConnectorError("disconnected");
      const current = scenario();
      if (current === "429") throw new ConnectorError("rate_limited");
      if (current === "500") throw new ConnectorError("unavailable");
      if (current === "expired") throw new ConnectorError("credential_expired");
      if (current === "offline") throw new ConnectorError("disconnected");
      if (current === "slow") {
        await new Promise<void>((_, reject) => {
          if (signal.aborted) reject(new ConnectorError("timeout"));
          else
            signal.addEventListener(
              "abort",
              () => reject(new ConnectorError("timeout")),
              { once: true },
            );
        });
      }
      if (signal.aborted) throw new ConnectorError("timeout");
      if (operation === "check") return checkResult;
      if (cursor !== undefined && cursor !== "page-2")
        throw new ConnectorError("invalid_cursor");
      if (cursor === "page-2" && resources.length < 2)
        throw new ConnectorError("invalid_cursor");
      const index = cursor === "page-2" ? 1 : 0;
      return {
        resources: resources.slice(index, index + 1),
        nextCursor: index + 1 < resources.length ? "page-2" : null,
        simulated: true,
      };
    },
    revoke() {
      revoked = true;
    },
  };
}

export type ConnectorOptions = Readonly<{
  timeoutMs?: number;
  failureThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
}>;

function create(
  mode: ConnectorMode,
  adapter: Adapter,
  options: ConnectorOptions,
): Connector {
  const timeout = options.timeoutMs ?? 1000;
  const threshold = options.failureThreshold ?? 3;
  const cooldown = options.cooldownMs ?? 30000;
  const now = options.now ?? Date.now;
  if (
    ![timeout, threshold, cooldown].every(
      (v) => Number.isSafeInteger(v) && v > 0,
    ) ||
    timeout > 30000 ||
    threshold > 100 ||
    cooldown > 3600000
  )
    throw new RangeError("invalid connector options");
  let revoked = false;
  let failures = 0;
  let openUntil = 0;
  let busy = false;
  let active: AbortController | undefined;
  async function execute(
    operation: "discover" | "check" | "sync",
    cursor?: string,
  ) {
    if (revoked) throw new ConnectorError("disconnected");
    // One in-flight request per instance avoids half-open stampedes and stale success.
    if (busy || (openUntil !== 0 && now() < openUntil))
      throw new ConnectorError("circuit_open");
    busy = true;
    const controller = new AbortController();
    active = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        adapter.call(operation, cursor, controller.signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new ConnectorError("timeout"));
          }, timeout);
        }),
      ]);
      if (revoked) throw new ConnectorError("disconnected");
      failures = 0;
      openUntil = 0;
      return result;
    } catch (error) {
      const code = error instanceof ConnectorError ? error.code : "unavailable";
      if (["rate_limited", "unavailable", "timeout"].includes(code)) {
        failures++;
        if (failures >= threshold || openUntil !== 0)
          openUntil = now() + cooldown;
      }
      throw new ConnectorError(code);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      active = undefined;
      busy = false;
    }
  }
  return {
    mode,
    capabilities: () => capabilities,
    async discover(cursor) {
      return (await execute("discover", cursor)) as Discovery;
    },
    async check() {
      return (await execute("check")) as Check;
    },
    async sync(cursor) {
      return (await execute("sync", cursor)) as Discovery;
    },
    // Fixed projection: never copy provider data, keys, tokens or error messages.
    redact() {
      return Object.freeze({ redacted: true });
    },
    async revoke() {
      revoked = true;
      active?.abort();
      adapter.revoke();
    },
  };
}

/** Local fixture adapter: no DNS, URLs, network or real credentials. */
export function sandboxConnector(options: ConnectorOptions = {}): Connector {
  return create(
    "sandbox",
    fixtureAdapter(() => "ok", fixtures),
    options,
  );
}

/** Deterministic, isolated failure simulator for contract tests. */
export function createSimulatedConnector(
  scenario: () => Scenario = () => "ok",
  options: ConnectorOptions = {},
  inventory: "full" | "project-only" = "full",
): Connector {
  return create(
    "simulated",
    fixtureAdapter(
      scenario,
      inventory === "project-only" ? fixtures.slice(0, 1) : fixtures,
    ),
    options,
  );
}
export const simulatedConnector = createSimulatedConnector();
export {
  createGitHubPilot,
  githubPilotRepository,
  type GitHubPilotEvidence,
} from "./github-pilot.js";
