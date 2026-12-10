import { chromium } from "@playwright/test";
import { createServer } from "node:https";
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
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
  const second = await browser.newContext({ ignoreHTTPSErrors: true });
  const secondPage = await second.newPage();
  await secondPage.goto(base + "/auth/login");
  await secondPage.locator("#username").fill("ci-user");
  await secondPage
    .locator("#password")
    .fill(readFileSync(dir + "/password", "utf8"));
  await secondPage.locator("#kc-login").click();
  await secondPage.locator("#otp").waitFor({ timeout: 15000 });
  await delay((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 1000);
  await secondPage.locator("#otp").fill(totp(secret));
  await secondPage
    .locator("#kc-otp-login-form")
    .locator("input[type=submit],button[type=submit]")
    .first()
    .click();
  await secondPage.waitForURL(base + "/auth/callback?**");
  assert.equal(
    (await second.request.get(base + "/auth/session")).status(),
    200,
  );
  assert.equal(
    (await (await context.request.get(base + "/auth/sessions")).json())
      .activeSessions,
    2,
  );
  const secondCookie = (await second.cookies(base)).find(
    (c) => c.name === "__Host-session",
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
  assert.equal(
    (await second.request.get(base + "/auth/session")).status(),
    401,
  );
  assert.equal(
    (
      await fetch(base + "/auth/session", {
        headers: { Cookie: "__Host-session=" + secondCookie.value },
      })
    ).status,
    401,
  );
  await second.close();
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
  const recovery = await browser.newContext({ ignoreHTTPSErrors: true });
  const recoveryPage = await recovery.newPage();
  await recoveryPage.goto(base + "/auth/recovery");
  await recoveryPage.getByRole("link", { name: /forgot password/i }).click();
  await recoveryPage.locator("#username").fill("ci-user");
  await recoveryPage
    .locator("input[type=submit],button[type=submit]")
    .first()
    .click();
  let message;
  for (let i = 0; i < 40; i++) {
    const inbox = await (
      await fetch("http://127.0.0.1:18025/api/v1/messages")
    ).json();
    if (inbox.messages?.length) {
      message = await (
        await fetch(
          "http://127.0.0.1:18025/api/v1/message/" + inbox.messages[0].ID,
        )
      ).json();
      break;
    }
    await delay(500);
  }
  assert.ok(message, "Recovery email must reach isolated mailbox");
  const resetLink =
    message.HTML?.match(/href="([^"]*action-token[^"]*)"/i)?.[1]?.replace(
      /&amp;/g,
      "&",
    ) ??
    message.Text?.match(/https:\/\/localhost:18443\/[^\s<>]+/g)?.find((link) =>
      link.includes("action-token"),
    );
  assert.ok(resetLink, "Recovery email must include action token");
  const resetUrl = new URL(resetLink);
  assert.equal(resetUrl.origin, "https://localhost:18443");
  await recoveryPage.goto(resetUrl.href);
  const resetForm = recoveryPage.locator("#password-new");
  const proceed = recoveryPage
    .locator("#kc-info-message a, a[href*='action-token']")
    .first();
  const otp = recoveryPage.locator("#otp");
  const enrollment = recoveryPage.locator("#kc-totp-settings-form");
  for (let i = 0; i < 6; i++) {
    await Promise.race([
      resetForm.waitFor({ timeout: 15000 }),
      proceed.waitFor({ timeout: 15000 }),
      otp.waitFor({ timeout: 15000 }),
      enrollment.waitFor({ timeout: 15000 }),
    ]).catch(() => {});
    if (await resetForm.isVisible()) break;
    if (await proceed.isVisible()) {
      await proceed.click();
      continue;
    }
    if (await enrollment.isVisible()) {
      const manualLink = recoveryPage.locator("#mode-manual");
      if (await manualLink.isVisible()) await manualLink.click();
      const newSecret = await recoveryPage
        .locator("#kc-totp-secret-key")
        .innerText({ timeout: 15000 });
      await recoveryPage.locator("#totp").fill(totp(newSecret));
      const userLabel = recoveryPage.locator("#userLabel");
      if (await userLabel.count())
        await userLabel.fill("Recovery authenticator");
      await enrollment
        .locator("input[type=submit],button[type=submit]")
        .first()
        .click();
      continue;
    }
    if (await otp.isVisible()) {
      await delay((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 1000);
      await otp.fill(totp(secret));
      await recoveryPage
        .locator("#kc-otp-login-form")
        .locator("input[type=submit],button[type=submit]")
        .first()
        .click();
      continue;
    }
    // Log only harmless test diagnostics, never URL query or page content.
    console.error(
      "Recovery checkpoint",
      new URL(recoveryPage.url()).pathname,
      await recoveryPage.title(),
      await recoveryPage
        .locator("form")
        .evaluateAll((forms) => forms.map((f) => f.id)),
    );
    break;
  }
  await resetForm.waitFor({ timeout: 15000 });
  const newPassword = randomBytes(24).toString("hex");
  await recoveryPage.locator("#password-new").fill(newPassword);
  await recoveryPage.locator("#password-confirm").fill(newPassword);
  await recoveryPage
    .locator("input[type=submit],button[type=submit]")
    .first()
    .click();
  // Recovery must not bypass MFA; normal login with the prior password fails.
  const verifyRecovery = await browser.newContext({ ignoreHTTPSErrors: true });
  const verifyPage = await verifyRecovery.newPage();
  await verifyPage.goto(base + "/auth/login");
  await verifyPage.locator("#username").fill("ci-user");
  await verifyPage
    .locator("#password")
    .fill(readFileSync(dir + "/password", "utf8"));
  await verifyPage.locator("#kc-login").click();
  await verifyPage.locator("#username").waitFor({ timeout: 15000 });
  assert.equal(
    (await verifyRecovery.request.get(base + "/auth/session")).status(),
    401,
  );
  await verifyPage.locator("#username").fill("ci-user");
  await verifyPage.locator("#password").fill(newPassword);
  await verifyPage.locator("#kc-login").click();
  await verifyPage
    .locator("#otp, #mode-manual")
    .first()
    .waitFor({ timeout: 15000 });
  assert.equal(
    (await verifyRecovery.request.get(base + "/auth/session")).status(),
    401,
  );
  await verifyRecovery.close();
  await recovery.close();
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
