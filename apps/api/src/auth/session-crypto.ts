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
