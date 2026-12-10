import { createHash, randomBytes } from "node:crypto";
import type { Redis } from "ioredis";
import type { ProviderSession } from "./oidc.js";
import { sealSession, openSession, SessionKeyring } from "./session-crypto.js";

const keyOf = (id: string) => "oidc:session:" + id;
const indexOf = (value: ProviderSession) =>
  "oidc:user:" +
  createHash("sha256")
    .update(JSON.stringify([value.identity.issuer, value.identity.subject]))
    .digest("hex");
const now = () => Math.floor(Date.now() / 1000);
export class SessionRegistry {
  constructor(
    private readonly redis: Redis,
    private readonly key: Buffer | SessionKeyring,
  ) {}
  async create(
    value: ProviderSession,
    startedAt = Date.now(),
    oldId?: string,
    expected?: string,
  ) {
    const id = randomBytes(32).toString("base64url");
    const ttl = Math.min(300, value.identity.expiresAt - now());
    if (ttl <= 0) throw new Error("Expired");
    const index = indexOf(value);
    const ok = await this.redis.eval(
      `local cutoff=tonumber(redis.call('GET',KEYS[2]) or '0')
      if cutoff>=tonumber(ARGV[4]) then return 0 end
      redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[5])
      if ARGV[6]~='' then
        if redis.call('GET',ARGV[6])~=ARGV[7] then return 0 end
        redis.call('DEL',ARGV[6]); redis.call('ZREM',KEYS[1],ARGV[8])
      elseif redis.call('ZCARD',KEYS[1])>=20 then return 0 end
      redis.call('SET',KEYS[3],ARGV[1],'EX',ARGV[2])
      redis.call('ZADD',KEYS[1],ARGV[3],ARGV[9])
      redis.call('EXPIRE',KEYS[1],600)
      return 1`,
      3,
      index,
      index + ":revoked",
      keyOf(id),
      this.key instanceof SessionKeyring
        ? this.key.seal(value, id)
        : sealSession(value, this.key, id),
      ttl,
      now() + ttl,
      startedAt,
      now(),
      oldId ? keyOf(oldId) : "",
      expected ?? "",
      oldId ?? "",
      id,
    );
    if (ok !== 1) throw new Error("Session revoked or limit exceeded");
    return { id, ttl };
  }
  async read(id: string) {
    const encrypted = await this.redis.get(keyOf(id));
    if (!encrypted) throw new Error("Expired");
    const value =
      this.key instanceof SessionKeyring
        ? this.key.open(encrypted, id)
        : openSession(encrypted, this.key, id);
    if (value.identity.expiresAt <= now()) throw new Error("Expired");
    return { value, encrypted };
  }
  async remove(id: string, expected?: string) {
    const { value, encrypted } = await this.read(id);
    if (expected && expected !== encrypted) throw new Error("Changed");
    await this.redis.eval(
      "if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('DEL',KEYS[1]); redis.call('ZREM',KEYS[2],ARGV[2]) end",
      2,
      keyOf(id),
      indexOf(value),
      encrypted,
      id,
    );
  }
  async claimRefresh(id: string) {
    const session = await this.read(id);
    const startedAt = Date.now();
    const ok = await this.redis.set("oidc:refresh:" + id, "1", "EX", 300, "NX");
    if (ok !== "OK") throw new Error("Refresh already claimed");
    return { ...session, startedAt };
  }
  async list(id: string) {
    const { value } = await this.read(id);
    const index = indexOf(value);
    const ids = await this.redis.zrangebyscore(index, now() + 1, "+inf");
    // Never expose bearer credentials, only count and expiration.
    return {
      activeSessions: ids.length,
      currentExpiresAt: value.identity.expiresAt,
    };
  }
  async revokeAll(id: string) {
    const { value, encrypted } = await this.read(id);
    const index = indexOf(value);
    const result = (await this.redis.eval(
      `if redis.call('GET',KEYS[3])~=ARGV[1] then return {} end
      local t=redis.call('TIME'); local timestamp=t[1]*1000+math.floor(t[2]/1000)
      redis.call('SET',KEYS[2],tostring(timestamp),'EX',600)
      local ids=redis.call('ZRANGE',KEYS[1],0,-1)
      local out={}
      for _,id in ipairs(ids) do
       local key='oidc:session:'..id; local value=redis.call('GET',key)
       if value then table.insert(out,id); table.insert(out,value) end
       redis.call('DEL',key)
      end
      redis.call('DEL',KEYS[1])
      return out`,
      3,
      index,
      index + ":revoked",
      keyOf(id),
      encrypted,
    )) as string[];
    if (!result.length) throw new Error("Session changed");
    const sessions: ProviderSession[] = [];
    let incomplete = false;
    for (let i = 0; i < result.length; i += 2)
      try {
        sessions.push(
          this.key instanceof SessionKeyring
            ? this.key.open(result[i + 1]!, result[i]!)
            : openSession(result[i + 1]!, this.key, result[i]!),
        );
      } catch {
        // Local revocation is already atomic; signal incomplete provider revocation.
        incomplete = true;
      }
    return { sessions, incomplete };
  }
}
