import { sandboxConfig, log } from "@opsentis/config";
try {
  const config = sandboxConfig(process.env);
  log("started", "collector");
  const timer = setInterval(
    () => log("simulated_heartbeat", "collector"),
    config.collectorInterval,
  );
  const stop = () => {
    clearInterval(timer);
    log("stopped", "collector");
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
} catch {
  log("startup_failed", "collector");
  process.exitCode = 1;
}
