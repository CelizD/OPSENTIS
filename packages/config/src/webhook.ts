import { createHmac, timingSafeEqual } from "node:crypto";
export type WebhookKey = { key: Buffer; expiresAt: number; revoked?: boolean };
export type WebhookReplayStore = {
  set(
    key: string,
    value: string,
    mode: "EX",
    seconds: number,
    condition: "NX",
  ): Promise<unknown>;
};
export async function verifyWebhook(
  input: {
    integration: string;
    timestamp: string;
    nonce: string;
    signature: string;
    body: Buffer;
  },
  key: WebhookKey,
  redis: WebhookReplayStore,
  now = Math.floor(Date.now() / 1000),
) {
  const { integration, timestamp, nonce, signature, body } = input;
  if (
    !/^[a-f0-9-]{36}$/.test(integration) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now - Number(timestamp)) > 300 ||
    !/^[A-Za-z0-9_-]{22,64}$/.test(nonce) ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    body.length > 1048576 ||
    key.key.length !== 32 ||
    key.revoked ||
    key.expiresAt <= now
  )
    throw new Error("Webhook rejected");
  const expected = createHmac("sha256", key.key)
    .update(integration + "." + timestamp + "." + nonce + ".")
    .update(body)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex")))
    throw new Error("Webhook rejected");
  if (
    (await redis.set(
      "webhook:" + integration + ":" + nonce,
      "1",
      "EX",
      601,
      "NX",
    )) !== "OK"
  )
    throw new Error("Webhook rejected");
}
// No caller-controlled destination is ever dereferenced. Outbound integrations
// remain disabled until a separately reviewed pinned transport is configured.
export function denyWebhookEgress(): never {
  throw new Error("Webhook outbound disabled");
}
