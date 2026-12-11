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
import { SessionRegistry } from "./session-registry.js";
import { dependencyUrl, secretValue, log } from "@opsentis/config";
import {
  beginLogin,
  exchangeCode,
  oidcConfig,
  type LoginState,
  type ProviderSession,
  renewSession,
  revokeProviderSession,
} from "./oidc.js";
import { PublicRoute } from "../authorization/metadata.js";
import { sessionKey, SessionKeyring } from "./session-crypto.js";
type Request = {
  ip?: string;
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
  const value = matches[0]!.slice(("__Host-" + name + "=").length);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}
@Injectable()
export class AuthStore implements OnApplicationShutdown {
  readonly config = oidcConfig(process.env);
  readonly key = this.config ? this.loadKey() : undefined;
  private loadKey() {
    const ring = secretValue(process.env, "OIDC_SESSION_KEYRING");
    const legacy = secretValue(process.env, "OIDC_SESSION_KEY");
    if (ring && legacy) throw new Error("Ambiguous session key source");
    return ring ? new SessionKeyring(ring) : sessionKey(legacy);
  }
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
  async limit(req: Request, action: string) {
    await this.ready();
    const count = await this.redis.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
      1,
      "oidc:limit:" + action + ":" + (req.ip ?? "unknown"),
    );
    return Number(count) <= 20;
  }
  async identity(req: Request) {
    const id = readCookie(req, "session");
    if (!this.config || !id || !this.key) throw new Error("No session");
    await this.ready();
    const { value } = await this.registry().read(id);
    const identity = value.identity;
    if (
      identity.expiresAt <= Math.floor(Date.now() / 1000) ||
      identity.acr !== "2" ||
      identity.issuer !== this.config.issuer
    )
      throw new Error("Invalid session");
    return identity;
  }
  registry() {
    if (!this.key) throw new Error("Disabled");
    return new SessionRegistry(this.redis, this.key);
  }
  async createSession(value: ProviderSession, startedAt?: number) {
    return this.registry().create(value, startedAt);
  }
  onApplicationShutdown() {
    this.redis.disconnect();
  }
}
@Controller("auth")
export class AuthController {
  constructor(private readonly store: AuthStore) {}
  @Get("login")
  @PublicRoute()
  async login(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!this.store.config) throw new Error("Disabled");
      await this.store.ready();
      if (!(await this.store.limit(req, "login"))) {
        res.status(429).json({ error: "Rate limit" });
        return;
      }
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
  @PublicRoute()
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
      if (!(await this.store.limit(req, "callback"))) {
        res.status(429).json({ error: "Rate limit" });
        return;
      }
      const value = await this.store.redis.getdel("oidc:state:" + state);
      if (!value) throw new Error("Replay");
      const loginState = JSON.parse(value) as LoginState;
      const identity = await exchangeCode(config, code, loginState);
      const oldSession = readCookie(req, "session");
      if (oldSession)
        await this.store
          .registry()
          .remove(oldSession)
          .catch(() => {});
      const { id: session, ttl } = await this.store.createSession(
        identity,
        loginState.startedAt,
      );
      res.setHeader("Set-Cookie", [
        cookie("oidc", "", 0),
        cookie("session", session, ttl),
      ]);
      log("authentication_succeeded", "api");
      res.status(200).json({ authenticated: true });
    } catch {
      log("authentication_rejected", "api");
      res.status(401).json({ error: "Authentication failed" });
    }
  }
  @Get("session")
  @PublicRoute()
  async session(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      await this.store.identity(req);
      res.status(200).json({ authenticated: true });
    } catch {
      res.status(401).json({ error: "Authentication required" });
    }
  }
  @Post("refresh")
  @PublicRoute()
  async refresh(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const config = this.store.config;
      const key = readCookie(req, "session");
      if (
        !config ||
        !key ||
        req.headers.origin !== new URL(config.redirectUri).origin
      )
        throw new Error("Invalid origin");
      if (!(await this.store.limit(req, "refresh"))) {
        res.status(429).json({ error: "Rate limit" });
        return;
      }
      const claimed = await this.store.registry().claimRefresh(key);
      let renewed;
      try {
        renewed = await renewSession(config, claimed.value);
      } catch (error) {
        await this.store
          .registry()
          .remove(key, claimed.encrypted)
          .catch(() => {});
        throw error;
      }
      let replacement;
      try {
        replacement = await this.store
          .registry()
          .create(renewed, claimed.startedAt, key, claimed.encrypted);
      } catch (error) {
        await revokeProviderSession(config, renewed).catch(() => {});
        throw error;
      }
      const { id, ttl } = replacement;
      res.setHeader("Set-Cookie", cookie("session", id, ttl));
      res.status(200).json({ authenticated: true });
    } catch {
      res.status(401).json({ error: "Renewal rejected" });
    }
  }
  @Get("sessions")
  @PublicRoute()
  async sessions(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      await this.store.identity(req);
      res
        .status(200)
        .json(await this.store.registry().list(readCookie(req, "session")!));
    } catch {
      res.status(401).json({ error: "Authentication required" });
    }
  }
  @Get("recovery")
  @PublicRoute()
  async recovery(@Req() req: Request, @Res() res: Response) {
    // Keycloak owns credentials and reset-email flow; no username is accepted here.
    return this.login(req, res);
  }
  @Post("logout")
  @PublicRoute()
  async logout(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
      const config = this.store.config;
      if (!config || req.headers.origin !== new URL(config.redirectUri).origin)
        throw new Error("Invalid origin");
      const key = readCookie(req, "session");
      if (key) {
        await this.store.ready();
        const { sessions, incomplete } = await this.store
          .registry()
          .revokeAll(key);
        log("session_revoked", "api");
        res.setHeader("Set-Cookie", cookie("session", "", 0));
        const results = await Promise.allSettled(
          sessions.map((s) => revokeProviderSession(config, s)),
        );
        if (incomplete || results.some((r) => r.status === "rejected")) {
          res.status(503).json({
            error: "Local sessions revoked; provider revocation incomplete",
          });
          return;
        }
      }
      res.setHeader("Set-Cookie", cookie("session", "", 0));
      res.status(200).json({ authenticated: false });
    } catch {
      res.status(403).json({ error: "Logout rejected" });
    }
  }
}
