import { chromium } from "@playwright/test";
import { createServer } from "node:https";
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const dir = process.env.AUTH_CI_DIR;
const app = spawn(process.execPath, ["apps/api/dist/main.js"], {
  env: {
    ...process.env,
    OPSENTIS_MODE: "sandbox",
    API_PORT: "19301",
    DATABASE_URL: "postgresql://local:local@127.0.0.1:1/test",
  },
  stdio: "inherit",
});
const proxy = createServer(
  { key: readFileSync(dir + "/tls.key"), cert: readFileSync(dir + "/tls.crt") },
  (req, res) => {
    const upstream = request(
      {
        hostname: "127.0.0.1",
        port: 19301,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.statusCode = 502;
      res.end();
    });
    req.pipe(upstream);
  },
);
await new Promise((r) => proxy.listen(19302, "127.0.0.1", r));
const base = "https://localhost:19302";
function totp(base32) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,
    acc = 0;
  const bytes = [];
  for (const char of base32.replace(/[^A-Z2-7]/gi, "").toUpperCase()) {
    acc = (acc << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 255);
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  return String(
    (hash.readUInt32BE(hash[hash.length - 1] & 15) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
}
const browser = await chromium.launch();
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + "/health/live")).ok) break;
    } catch {}
    await delay(100);
  }
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await page.goto(base + "/auth/login");
  await page.locator("#username").fill("ci-user");
  await page.locator("#password").fill(readFileSync(dir + "/password", "utf8"));
  await page.locator("#kc-login").click();
  // Required-action enrolment: manual secret is shown in Keycloak's OTP form.
  const manual = page.locator("#mode-manual");
  await manual.waitFor({ timeout: 15000 });
  await manual.click();
  const secret = await page
    .locator("#kc-totp-secret-key")
    .innerText({ timeout: 15000 });
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    401,
  );
  await page.locator("#totp").fill(totp(secret));
  const label = page.locator("#userLabel");
  if (await label.count()) await label.fill("CI authenticator");
  await page
    .locator("#kc-totp-settings-form")
    .locator("input[type=submit], button[type=submit]")
    .first()
    .click();
  await page.waitForURL(base + "/auth/callback?**");
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    200,
  );
  const old = (await context.cookies(base)).find(
    (c) => c.name === "__Host-session",
  );
  assert.ok(old?.secure && old.httpOnly && old.sameSite === "Lax");
  const callback = page.url();
  assert.equal((await context.request.get(callback)).status(), 401);
  assert.equal(
    (
      await context.request.post(base + "/auth/refresh", {
        headers: { Origin: "https://evil.invalid" },
      })
    ).status(),
    401,
  );
  assert.equal(
    (
      await context.request.post(base + "/auth/refresh", {
        headers: { Origin: base },
      })
    ).status(),
    200,
  );
  const fresh = (await context.cookies(base)).find(
    (c) => c.name === "__Host-session",
  );
  assert.notEqual(old.value, fresh.value);
  assert.equal(
    (
      await fetch(base + "/auth/session", {
        headers: { Cookie: "__Host-session=" + old.value },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await context.request.post(base + "/auth/logout", {
        headers: { Origin: base },
      })
    ).status(),
    200,
  );
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    401,
  );
  await page.goto(base + "/auth/login");
  await page.locator("#username").waitFor({ timeout: 15000 });
  await page.locator("#username").fill("ci-user");
  await page.locator("#password").fill(readFileSync(dir + "/password", "utf8"));
  await page.locator("#kc-login").click();
  await page.locator("#otp").waitFor({ timeout: 15000 });
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    401,
  );
  // Avoid reusing the TOTP enrollment time step.
  await delay((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 1000);
  const validCode = totp(secret);
  const invalidCode = String((Number(validCode) + 1) % 1000000).padStart(
    6,
    "0",
  );
  await page.locator("#otp").fill(invalidCode);
  await page
    .locator("#kc-otp-login-form")
    .locator("input[type=submit],button[type=submit]")
    .first()
    .click();
  await page.locator("#otp").waitFor({ timeout: 15000 });
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    401,
  );
  await page.locator("#otp").fill(totp(secret));
  await page
    .locator("#kc-otp-login-form")
    .locator("input[type=submit],button[type=submit]")
    .first()
    .click();
  await page.waitForURL(base + "/auth/callback?**");
  assert.equal(
    (await context.request.get(base + "/auth/session")).status(),
    200,
  );
  const expiring = (await context.cookies(base)).find(
    (c) => c.name === "__Host-session",
  );
  assert.ok(
    expiring &&
      expiring.expires > Date.now() / 1000 &&
      expiring.expires <= Date.now() / 1000 + 45,
  );
  await delay(Math.max(0, expiring.expires * 1000 - Date.now()) + 1000);
  assert.equal(
    (
      await fetch(base + "/auth/session", {
        headers: { Cookie: "__Host-session=" + expiring.value },
      })
    ).status,
    401,
  );
  let limited = false;
  for (let i = 0; i < 25; i++) {
    const result = await context.request.get(base + "/auth/login", {
      maxRedirects: 0,
    });
    if (result.status() === 429) {
      limited = true;
      break;
    }
    assert.equal(result.status(), 302);
  }
  assert.ok(limited, "Rate limit must reject excess logins");

  console.log(
    "Real Keycloak TLS login, OTP, replay, refresh rotation, logout passed",
  );
} catch (error) {
  console.error("Authentication integration failed at browser checkpoint");
  throw error;
} finally {
  await browser.close();
  proxy.close();
  app.kill("SIGTERM");
}
