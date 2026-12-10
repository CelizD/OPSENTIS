import { createHmac, randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  verifyWebhook,
  denyWebhookEgress,
} from "../packages/config/src/webhook.js";
describe("webhook boundary", () => {
  it("denies bad signatures, replay, stale and revoked credentials", async () => {
    const now = Math.floor(Date.now() / 1000),
      key = { key: randomBytes(32), expiresAt: now + 600 };
    const body = Buffer.from("synthetic"),
      integration = "10000000-0000-0000-0000-000000000001",
      timestamp = String(now),
      nonce = randomBytes(20).toString("base64url");
    const signature = createHmac("sha256", key.key)
      .update(integration + "." + timestamp + "." + nonce + ".")
      .update(body)
      .digest("hex");
    const input = { integration, timestamp, nonce, signature, body };
    const seen = new Set<string>();
    const redis = {
      async set(k: string) {
        if (seen.has(k)) return null;
        seen.add(k);
        return "OK";
      },
    };
    await expect(
      verifyWebhook({ ...input, signature: "0".repeat(64) }, key, redis, now),
    ).rejects.toThrow();
    await expect(
      verifyWebhook(input, { ...key, revoked: true }, redis, now),
    ).rejects.toThrow();
    await expect(verifyWebhook(input, key, redis, now + 301)).rejects.toThrow();
    await verifyWebhook(input, key, redis, now);
    await expect(verifyWebhook(input, key, redis, now)).rejects.toThrow();
    expect(() => denyWebhookEgress()).toThrow();
  });
});
