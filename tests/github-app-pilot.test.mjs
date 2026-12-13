import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { test } from "node:test";
import { runGitHubAppPilot } from "../scripts/integrations/github-app-pilot.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const env = {
  OPSENTIS_GITHUB_APP_ID: "123",
  OPSENTIS_GITHUB_INSTALLATION_ID: "456",
  OPSENTIS_GITHUB_PRIVATE_KEY: privateKey.export({
    type: "pkcs8",
    format: "pem",
  }),
};
const repoId = 1490676404;
const token = "synthetic-installation-token";
const issue = "/app/installations/456/access_tokens";
const list = "/installation/repositories";
const revoke = "/installation/token";
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status });
const issued = (overrides = {}) =>
  json(
    {
      token,
      expires_at: new Date(Date.now() + 3600000).toISOString(),
      permissions: { metadata: "read" },
      ...overrides,
    },
    201,
  );
const listed = (id = repoId) =>
  json({ total_count: 1, repositories: [{ id }] });
const empty = (status) => new Response(null, { status });

function fixture(responses, config = env) {
  const calls = [];
  const evidence = [];
  const reports = [];
  return {
    calls,
    evidence,
    reports,
    run: () =>
      runGitHubAppPilot({
        env: config,
        transport: async (url, options) => {
          assert.equal(new URL(url).origin, "https://api.github.com");
          assert.equal(options.redirect, "error");
          assert.equal(options.credentials, "omit");
          assert.ok(options.signal instanceof AbortSignal);
          calls.push({ path: new URL(url).pathname, ...options });
          const next = responses.shift();
          assert.ok(next, "unexpected provider request");
          return next;
        },
        audit: (...record) => evidence.push(record),
        report: (message) => reports.push(message),
      }),
  };
}

test("scoped token, signed App JWT, remote revoke and post-revoke denial", async () => {
  const f = fixture([issued(), listed(), empty(204), empty(401)]);
  const observation = await f.run();
  assert.deepEqual(Object.keys(observation).sort(), [
    "observedAt",
    "provider",
    "repositoryId",
    "scope",
    "simulated",
    "tokenRevoked",
  ]);
  assert.equal(observation.repositoryId, repoId);
  assert.equal(observation.tokenRevoked, true);
  assert.ok(!JSON.stringify(observation).includes(token));
  assert.deepEqual(
    f.calls.map((c) => [c.method, c.path]),
    [
      ["POST", issue],
      ["GET", list],
      ["DELETE", revoke],
      ["GET", list],
    ],
  );
  assert.deepEqual(JSON.parse(f.calls[0].body), {
    repository_ids: [repoId],
    permissions: { metadata: "read" },
  });
  const jwt = f.calls[0].headers.authorization.slice(7);
  const [header, payload, signature] = jwt.split(".");
  assert.equal(JSON.parse(Buffer.from(header, "base64url")).alg, "RS256");
  assert.equal(JSON.parse(Buffer.from(payload, "base64url")).iss, "123");
  assert.ok(
    verify(
      "RSA-SHA256",
      Buffer.from(header + "." + payload),
      publicKey,
      Buffer.from(signature, "base64url"),
    ),
  );
  assert.ok(
    f.calls
      .slice(1)
      .every((c) => c.headers.authorization === "Bearer " + token),
  );
  assert.equal(f.reports.at(-1), "Remote revocation verified");
  assert.ok(!JSON.stringify([f.evidence, f.reports]).includes(token));
  assert.ok(!JSON.stringify([f.evidence, f.reports]).includes(jwt));
});

for (const [name, response] of [
  ["excess permission", () => issued({ permissions: { metadata: "write" } })],
  [
    "extra scope",
    () => issued({ permissions: { metadata: "read", contents: "read" } }),
  ],
  ["expired token", () => issued({ expires_at: new Date(0).toISOString() })],
  ["invalid expiry", () => issued({ expires_at: "invalid" })],
]) {
  test("rejects " + name + " and attempts cleanup", async () => {
    const f = fixture([response(), empty(204)]);
    await assert.rejects(f.run());
    assert.deepEqual(
      f.calls.map((c) => c.method),
      ["POST", "DELETE"],
    );
    assert.equal(f.reports.length, 0);
  });
}

test("rejects another repository and revokes the token", async () => {
  const f = fixture([issued(), listed(repoId + 1), empty(204)]);
  await assert.rejects(f.run());
  assert.deepEqual(
    f.calls.map((c) => c.method),
    ["POST", "GET", "DELETE"],
  );
});

test("rejects failed revocation and retries cleanup", async () => {
  const f = fixture([issued(), listed(), empty(500), empty(204)]);
  await assert.rejects(f.run());
  assert.deepEqual(
    f.calls.map((c) => c.method),
    ["POST", "GET", "DELETE", "DELETE"],
  );
  assert.ok(!f.reports.includes("Remote revocation verified"));
});

test("rejects token still accepted after revoke", async () => {
  const f = fixture([issued(), listed(), empty(204), listed()]);
  await assert.rejects(f.run());
  assert.ok(!f.reports.includes("Remote revocation verified"));
});

test("rejects invalid configuration without contacting provider", async () => {
  const f = fixture([], { ...env, OPSENTIS_GITHUB_INSTALLATION_ID: "wrong" });
  await assert.rejects(f.run());
  assert.equal(f.calls.length, 0);
});

test("rejects denied issuance without reading or revoking an unknown token", async () => {
  const f = fixture([empty(403)]);
  await assert.rejects(f.run());
  assert.equal(f.calls.length, 1);
});
