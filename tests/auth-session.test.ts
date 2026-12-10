import { randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  sealSession,
  openSession,
  sessionKey,
} from "../apps/api/src/auth/session-crypto.js";
const value = {
  identity: {
    issuer: "https://id.example",
    subject: "id",
    expiresAt: 123,
    acr: "2",
  },
  refreshToken: "synthetic-token",
};
describe("encrypted session storage", () => {
  it("requires a 256-bit key", () => {
    expect(() => sessionKey(undefined)).toThrow();
    expect(() => sessionKey("short")).toThrow();
    expect(sessionKey(randomBytes(32).toString("hex"))).toHaveLength(32);
  });
  it("encrypts, authenticates and binds to session id", () => {
    const key = randomBytes(32);
    const sealed = sealSession(value, key, "id");
    expect(sealed).not.toContain(value.refreshToken);
    expect(sealSession(value, key, "id")).not.toBe(sealed);
    expect(openSession(sealed, key, "id")).toEqual(value);
    expect(() => openSession(sealed, key, "different")).toThrow();
    expect(() => openSession(sealed, randomBytes(32), "id")).toThrow();
    const tampered = Buffer.from(sealed, "base64url");
    tampered[30] = tampered[30]! ^ 1;
    expect(() =>
      openSession(tampered.toString("base64url"), key, "id"),
    ).toThrow();
  });
});
