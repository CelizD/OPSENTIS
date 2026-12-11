import "reflect-metadata";
import {
  AuthorizationService,
  AuditController,
  InventoryController,
  ProjectAuthorizationController,
  RouteGuard,
} from "./authorization/controller.js";
import { PublicRoute } from "./authorization/metadata.js";
import { APP_GUARD } from "@nestjs/core";
import { AuthController, AuthStore } from "./auth/controller.js";
import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
  OnApplicationShutdown,
  Injectable,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { sandboxConfig, dependencyUrl, log } from "@opsentis/config";
import { createPool } from "@opsentis/db";
import type { Health } from "@opsentis/contracts";
import { Redis } from "ioredis";
@Injectable()
class Dependencies implements OnApplicationShutdown {
  private readonly pool = createPool(
    dependencyUrl(process.env, "DATABASE_URL"),
  );
  private readonly redis = new Redis(dependencyUrl(process.env, "REDIS_URL"), {
    lazyConnect: true,
    connectTimeout: 1000,
    commandTimeout: 1000,
    maxRetriesPerRequest: 0,
    retryStrategy: (attempt) => Math.min(attempt * 100, 1000),
    enableOfflineQueue: false,
  });
  constructor() {
    this.redis.on("error", () => log("redis_unavailable", "api"));
  }
  async ready(): Promise<boolean> {
    try {
      if (this.redis.status === "wait") await this.redis.connect();
      if (this.redis.status !== "ready") return false;
      const [db, cache] = await Promise.all([
        this.pool.query(
          "SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolname = 'opsentis_api' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb",
        ),
        this.redis.ping(),
      ]);
      return db.rowCount === 1 && cache === "PONG";
    } catch {
      return false;
    }
  }
  async onApplicationShutdown() {
    this.redis.disconnect();
    await this.pool.end();
  }
}
@Controller("health")
class HealthController {
  constructor(private readonly deps: Dependencies) {}
  @Get("live") @PublicRoute() live(): Health {
    return { status: "ok", mode: "sandbox" };
  }
  @Get("ready") @PublicRoute() async ready(): Promise<Health> {
    if (!(await this.deps.ready()))
      throw new ServiceUnavailableException({
        status: "unavailable",
        mode: "sandbox",
      });
    return this.live();
  }
}
@Module({
  controllers: [
    HealthController,
    AuthController,
    ProjectAuthorizationController,
    AuditController,
    InventoryController,
  ],
  providers: [
    Dependencies,
    AuthStore,
    AuthorizationService,
    { provide: APP_GUARD, useClass: RouteGuard },
  ],
})
class AppModule {}
async function main() {
  const config = sandboxConfig(process.env);
  const app = await NestFactory.create(AppModule, { logger: false });
  app.getHttpAdapter().getInstance().disable("x-powered-by");
  app.use(
    (
      _req: unknown,
      res: { setHeader(name: string, value: string): void },
      next: () => void,
    ) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
      next();
    },
  );
  app.enableShutdownHooks();
  await app.listen(config.apiPort, "0.0.0.0");
  log("started", "api");
}
main().catch(() => {
  log("startup_failed", "api");
  process.exitCode = 1;
});
