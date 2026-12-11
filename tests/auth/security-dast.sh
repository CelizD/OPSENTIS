#!/bin/sh
set -eu
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { test } from "node:test";

const base = "http://127.0.0.1:3001";
const tenant = "10000000-0000-0000-0000-000000000001";
const project = "20000000-0000-0000-0000-000000000001";
const target = "/api/v1/organizations/" + tenant + "/projects/" + project;
test("sandbox DAST: headers, unauthenticated abuse and disabled egress", async () => {
  const health = await fetch(base + "/health/live");
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("x-frame-options"), "DENY");
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.equal(health.headers.get("x-powered-by"), null);
  assert.match(health.headers.get("content-security-policy"), /default-src 'none'/);
  const cases = [
    [target, { headers: { "X-Role": "owner", "X-Tenant": tenant } }, 401],
    [target, { headers: { Authorization: "Bearer invalid" } }, 401],
    [target, { method: "PATCH", body: '{"name":"unauthorized"}', headers: { "Content-Type": "application/json" } }, 401],
    ["/api/v1/organizations/" + tenant + "/audit/export", {}, 401],
    ["/auth/refresh", { method: "POST", headers: { Origin: "https://evil.invalid" } }, 401],
    ["/auth/logout", { method: "POST", headers: { Origin: "https://evil.invalid" } }, 403],
    ["/webhooks/" + project, { method: "POST", body: '{"url":"http://169.254.169.254/"}' }, 404],
  ];
  for (const [path, options, status] of cases) {
    const result = await fetch(base + path, options);
    assert.equal(result.status, status, path);
    assert.equal(result.headers.get("cache-control"), "no-store");
    const body = await result.text();
    assert.doesNotMatch(body, /postgresql:\/\/|redis:\/\/|stack trace|token_digest/);
  }
});
JS
