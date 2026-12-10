import { Worker, Queue } from "bullmq";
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
  async function shutdown() {
    if (closing) return;
    closing = true;
    clearInterval(timer);
    await pending;
    await worker.close();
    await queue.close();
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
