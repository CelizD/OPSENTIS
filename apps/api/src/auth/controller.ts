import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Injectable,
  OnApplicationShutdown,
} from "@nestjs/common";
import { Redis } from "ioredis";
import { randomBytes } from "node:crypto";
import { dependencyUrl } from "@opsentis/config";
import {
  beginLogin,
  exchangeCode,
  oidcConfig,
  type LoginState,
} from "./oidc.js";
type Request = {
  headers: { cookie?: string; origin?: string };
  query: Record<string, unknown>;
};
type Response = {
  setHeader(name: string, value: string | string[]): void;
  status(code: number): Response;
  json(body: unknown): void;
  redirect(code: number, url: string): void;
};
const cookie = (name: string, value: string, seconds: number) =>
  `__Host-${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
function readCookie(req: Request, name: string) {
  const matches = (req.headers.cookie ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x.startsWith("__Host-" + name + "="));
  if (matches.length !== 1) return undefined;
  const value = matches[0]!.split("=")[1];
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}
@Injectable()
export class AuthStore implements OnApplicationShutdown {
  readonly config = oidcConfig(process.env);
  readonly redis = new Redis(dependencyUrl(process.env, "REDIS_URL"), {
    lazyConnect: true,
    connectTimeout: 1000,
    commandTimeout: 1000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
  });
  constructor() {
    this.redis.on("error", () => {});
  }
  async ready() {
    if (this.redis.status === "wait") await this.redis.connect();
  }
  onApplicationShutdown() {
    this.redis.disconnect();
  }
}
@Controller("auth")
export class AuthController {
  constructor(private readonly store: AuthStore) {}
  @Get("login")
  async login(@Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!this.store.config) throw new Error("Disabled");
      await this.store.ready();
      const login = beginLogin(this.store.config);
      await this.store.redis.set(
        "oidc:state:" + login.state.state,
        JSON.stringify(login.state),
        "EX",
        300,
      );
      res.setHeader("Set-Cookie", cookie("oidc", login.state.state, 300));
      res.redirect(302, login.url);
    } catch {
      res.status(503).json({ error: "Authentication unavailable" });
    }
  }
  @Get("callback")
  async callback(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Set-Cookie", cookie("oidc", "", 0));
    try {
      const config = this.store.config;
      const state = readCookie(req, "oidc");
      const { code, state: returned } = req.query;
      if (
        !config ||
        !state ||
        returned !== state ||
        typeof code !== "string" ||
        code.length > 2048 ||
        !code
      )
        throw new Error("Invalid callback");
      await this.store.ready();
      const value = await this.store.redis.getdel("oidc:state:" + state);
      if (!value) throw new Error("Replay");
      const identity = await exchangeCode(
        config,
        code,
        JSON.parse(value) as LoginState,
      );
      const session = randomBytes(32).toString("base64url");
      const ttl = Math.min(
        300,
        identity.expiresAt - Math.floor(Date.now() / 1000),
      );
      if (ttl <= 0) throw new Error("Expired");
      const oldSession = readCookie(req, "session");
      if (oldSession) await this.store.redis.del("oidc:session:" + oldSession);
      await this.store.redis.set(
        "oidc:session:" + session,
        JSON.stringify(identity),
        "EX",
        ttl,
      );
      res.setHeader("Set-Cookie", [
        cookie("oidc", "", 0),
        cookie("session", session, ttl),
      ]);
      res.status(200).json({ authenticated: true });
    } catch {
      res.status(401).json({ error: "Authentication failed" });
    }
  }
  @Get("session")
  async session(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const key = readCookie(req, "session");
      if (!this.store.config || !key) throw new Error("No session");
      await this.store.ready();
      const value = await this.store.redis.get("oidc:session:" + key);
      if (!value) throw new Error("Expired");
      const identity = JSON.parse(value);
      if (identity.expiresAt <= Math.floor(Date.now() / 1000))
        throw new Error("Expired");
      res.status(200).json({ authenticated: true });
    } catch {
      res.status(401).json({ error: "Authentication required" });
    }
  }
  @Post("logout")
  async logout(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const config = this.store.config;
      if (!config || req.headers.origin !== new URL(config.redirectUri).origin)
        throw new Error("Invalid origin");
      const key = readCookie(req, "session");
      if (key) {
        await this.store.ready();
        await this.store.redis.del("oidc:session:" + key);
      }
      res.setHeader("Set-Cookie", cookie("session", "", 0));
      res.status(200).json({ authenticated: false });
    } catch {
      res.status(403).json({ error: "Logout rejected" });
    }
  }
}
