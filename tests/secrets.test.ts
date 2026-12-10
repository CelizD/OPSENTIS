import { randomBytes } from "node:crypto";
import {
  mkdtempSync,
  writeFileSync,
  chmodSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { log } from "../packages/config/src/index.js";
import { secretValue } from "../packages/config/src/secrets.js";
import {
  SessionKeyring,
  sealSession,
} from "../apps/api/src/auth/session-crypto.js";
const key = () => randomBytes(32).toString("hex");
const now = Math.floor(Date.now() / 1000);
const entry = (id: string) => ({ id, key: key(), expiresAt: now + 600 });
const value = {
  identity: {
    issuer: "https://id.example",
    subject: "user",
    expiresAt: now + 300,
    acr: "2",
  },
  refreshToken: "synthetic-token",
};
describe("credential lifecycle", () => {
  it("reads private files and rejects ambiguous, public and symlink sources", () => {
    const dir = mkdtempSync(join(tmpdir(), "opsentis-"));
    try {
      const file = join(dir, "secret");
      writeFileSync(file, "synthetic\n", { mode: 0o600 });
      expect(secretValue({ TOKEN_FILE: file }, "TOKEN")).toBe("synthetic");
      expect(() =>
        secretValue({ TOKEN_FILE: file, TOKEN: "other" }, "TOKEN"),
      ).toThrow("Ambiguous");
      chmodSync(file, 0o644);
      expect(() => secretValue({ TOKEN_FILE: file }, "TOKEN")).toThrow(
        "Secret unavailable",
      );
      chmodSync(file, 0o600);
      symlinkSync(file, join(dir, "link"));
      expect(() =>
        secretValue({ TOKEN_FILE: join(dir, "link") }, "TOKEN"),
      ).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("rotates with bounded overlap and rejects revoked, expired and tampered keys", () => {
    const old = entry("legacy"),
      next = entry("next");
    const ring = (active: string, keys: unknown[]) =>
      new SessionKeyring(JSON.stringify({ active, keys }));
    const legacy = sealSession(value, Buffer.from(old.key, "hex"), "id");
    const initial = ring("legacy", [old, next]);
    const ciphertext = initial.seal(value, "id");
    const rotated = ring("next", [old, next]);
    expect(rotated.open(legacy, "id")).toEqual(value);
    expect(rotated.open(ciphertext, "id")).toEqual(value);
    expect(rotated.seal(value, "id")).toMatch(/^v1\.next\./);
    expect(() =>
      rotated.open(ciphertext.replace("legacy", "next"), "id"),
    ).toThrow();
    expect(() => rotated.open(ciphertext, "other")).toThrow();
    for (const unavailable of [
      { ...old, revoked: true },
      { ...old, expiresAt: now - 1 },
    ]) {
      const r = ring("next", [unavailable, next]);
      expect(() => r.open(ciphertext, "id")).toThrow();
      expect(() => r.open(legacy, "id")).toThrow();
    }
    expect(() => ring("legacy", [{ ...old, revoked: true }])).toThrow();
    expect(() => ring("next", [next, { ...next, id: "duplicate" }])).toThrow();
  });
});

it("does not emit arbitrary log content", () => {
  const spy = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    log("Bearer synthetic-secret", "postgres://secret");
    const line = JSON.parse(String(spy.mock.calls[0]![0]));
    expect(line.event).toBe("redacted_event");
    expect(line.component).toBe("unknown");
    expect(JSON.stringify(line)).not.toContain("secret");
  } finally {
    spy.mockRestore();
  }
});
