import { Worker, Queue } from "bullmq";
import { createPool, dispatchOutbox, consumeEvent } from "@opsentis/db";
import { sandboxConfig, dependencyUrl, log } from "@opsentis/config";
async function main() {
  const config = sandboxConfig(process.env);
  const url = new URL(dependencyUrl(process.env, "REDIS_URL"));
  const connection = {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: Number(url.pathname.slice(1) || 0),
    maxRetriesPerRequest: null,
    tls: url.protocol === "rediss:" ? {} : undefined,
  };
  const tenants = new Set(
    (process.env.OUTBOX_TENANT_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  for (const tenant of tenants)
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        tenant,
      )
    )
      throw new Error("Invalid configured tenant");
  const pool = tenants.size
    ? createPool(dependencyUrl(process.env, "DATABASE_URL"))
    : undefined;
  const queue = new Queue("opsentis-sandbox", {
    connection: {
      ...connection,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    },
  });
  const worker = new Worker(
    "opsentis-sandbox",
    async (job) => {
      if (job.name === "outbox") {
        const { tenantId, eventId } = job.data;
        if (!pool || !tenants.has(tenantId) || typeof eventId !== "string")
          throw new Error("Untrusted event scope");
        await consumeEvent(pool, tenantId, eventId);
        log("outbox_consumed", "worker");
        return { consumed: true };
      }
      if (job.name !== "heartbeat") throw new Error("Unsupported job");
      log("heartbeat", "worker");
      return { simulated: true };
    },
    { connection, concurrency: 1 },
  );
  worker.on("error", () => log("queue_error", "worker"));
  queue.on("error", () => log("queue_error", "worker"));
  let closing = false;
  let enqueueing = false;
  let pending: Promise<unknown> = Promise.resolve();
  const timer = setInterval(() => {
    if (!closing && !enqueueing) {
      enqueueing = true;
      pending = queue
        .add(
          "heartbeat",
          {},
          {
            jobId:
              "heartbeat-" + Math.floor(Date.now() / config.workerInterval),
            removeOnComplete: 10,
            removeOnFail: 10,
          },
        )
        .catch(() => log("enqueue_failed", "worker"))
        .finally(() => {
          enqueueing = false;
        });
    }
  }, config.workerInterval);
  let dispatching = false;
  let dispatchPending: Promise<unknown> = Promise.resolve();
  const outboxTimer = setInterval(() => {
    if (closing || dispatching || !pool) return;
    dispatching = true;
    dispatchPending = (async () => {
      for (const tenantId of tenants) {
        if (closing) break;
        await dispatchOutbox(pool, tenantId, async (event) => {
          await queue.add(
            "outbox",
            { tenantId, eventId: event.id },
            {
              jobId: `outbox-${tenantId}-${event.id}`,
              attempts: 5,
              backoff: { type: "exponential", delay: 1000 },
              removeOnComplete: 1000,
              removeOnFail: 1000,
            },
          );
        });
      }
    })()
      .catch(() => log("outbox_dispatch_failed", "worker"))
      .finally(() => {
        dispatching = false;
      });
  }, 1000);
  async function shutdown() {
    if (closing) return;
    closing = true;
    clearInterval(timer);
    clearInterval(outboxTimer);
    await dispatchPending;
    await pending;
    await worker.close();
    await queue.close();
    await pool?.end();
    log("stopped", "worker");
  }
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  log("started", "worker");
}
main().catch(() => {
  log("startup_failed", "worker");
  process.exitCode = 1;
});
