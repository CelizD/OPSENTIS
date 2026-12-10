import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { ProviderSession } from "./oidc.js";

export function sessionKey(raw: string | undefined): Buffer {
  if (!raw || !/^[0-9a-fA-F]{64}$/.test(raw))
    throw new Error("OIDC session key required");
  return Buffer.from(raw, "hex");
}
export function sealSession(
  value: ProviderSession,
  key: Buffer,
  id: string,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
export function openSession(
  value: string,
  key: Buffer,
  id: string,
): ProviderSession {
  const data = Buffer.from(value, "base64url");
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString(
      "utf8",
    ),
  ) as ProviderSession;
}

// A keyring is loaded at startup; all replicas must receive the same configuration.
// The version and key id are authenticated as additional data.
type Entry = { id: string; key: Buffer; expiresAt: number; revoked: boolean };
export class SessionKeyring {
  private readonly keys: Map<string, Entry>;
  constructor(raw: string) {
    try {
      const parsed = JSON.parse(raw) as {
        active: string;
        keys: {
          id: string;
          key: string;
          expiresAt: number;
          revoked?: boolean;
        }[];
      };
      if (
        !Array.isArray(parsed.keys) ||
        parsed.keys.length < 1 ||
        parsed.keys.length > 8
      )
        throw new Error();
      this.keys = new Map();
      for (const e of parsed.keys) {
        if (
          !/^[A-Za-z0-9_-]{1,32}$/.test(e.id) ||
          this.keys.has(e.id) ||
          !Number.isSafeInteger(e.expiresAt) ||
          e.expiresAt <= 0 ||
          (e.revoked !== undefined && typeof e.revoked !== "boolean")
        )
          throw new Error();
        const key = sessionKey(e.key);
        if (
          [...this.keys.values()].some((existing) => existing.key.equals(key))
        )
          throw new Error();
        this.keys.set(e.id, {
          id: e.id,
          key,
          expiresAt: e.expiresAt,
          revoked: e.revoked === true,
        });
      }
      this.active = parsed.active;
      this.usable(this.active);
    } catch {
      throw new Error("Invalid session keyring");
    }
  }
  private readonly active: string;
  private usable(id: string) {
    const e = this.keys.get(id);
    if (!e || e.revoked || e.expiresAt <= Math.floor(Date.now() / 1000))
      throw new Error("Session key unavailable");
    return e;
  }
  seal(value: ProviderSession, id: string) {
    const e = this.usable(this.active);
    return (
      "v1." +
      e.id +
      "." +
      sealSession(value, e.key, JSON.stringify(["v1", e.id, id]))
    );
  }
  open(value: string, id: string) {
    const parts = value.split(".");
    if (parts.length === 1)
      return openSession(value, this.usable("legacy").key, id);
    if (parts.length !== 3 || parts[0] !== "v1")
      throw new Error("Invalid session envelope");
    const e = this.usable(parts[1]!);
    return openSession(parts[2]!, e.key, JSON.stringify(["v1", e.id, id]));
  }
}
