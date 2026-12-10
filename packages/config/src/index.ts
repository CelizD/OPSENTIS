export function sandboxConfig(env: NodeJS.ProcessEnv) {
  if (env.OPSENTIS_MODE !== "sandbox")
    throw new Error("OPSENTIS_MODE must be sandbox");
  return {
    mode: "sandbox" as const,
    apiPort: integer(env.API_PORT, 3001, 1, 65535),
    workerInterval: integer(env.WORKER_INTERVAL_MS, 1000, 100, 60000),
    collectorInterval: integer(env.COLLECTOR_INTERVAL_MS, 5000, 100, 60000),
  };
}
function integer(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = raw === undefined ? fallback : Number(raw);
  if (
    (raw !== undefined && !/^\d+$/.test(raw)) ||
    !Number.isSafeInteger(n) ||
    n < min ||
    n > max
  )
    throw new Error("Invalid numeric environment setting");
  return n;
}
export function dependencyUrl(
  env: NodeJS.ProcessEnv,
  key: "DATABASE_URL" | "REDIS_URL",
): string {
  const raw = env[key];
  if (!raw) throw new Error(key + " missing");
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error(key + " invalid");
  }
  const schemes =
    key === "DATABASE_URL"
      ? ["postgres:", "postgresql:"]
      : ["redis:", "rediss:"];
  if (!schemes.includes(u.protocol) || !u.hostname)
    throw new Error(key + " invalid");
  return raw;
}
export function log(event: string, component: string) {
  console.log(
    JSON.stringify({
      event,
      component,
      at: new Date().toISOString(),
      mode: "sandbox",
    }),
  );
}
