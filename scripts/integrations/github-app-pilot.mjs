import { createSign } from "node:crypto";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";

const repoId = 1490676404;
const host = "https://api.github.com";
const list = "/installation/repositories";
const revoke = "/installation/token";
const defaultAudit = (method, path, status) =>
  console.log(
    JSON.stringify({
      method,
      host,
      path,
      status,
      at: new Date().toISOString(),
    }),
  );

async function request(transport, audit, issue, method, path, token, body) {
  assert.ok(
    (method === "GET" && path === list) ||
      (method === "DELETE" && path === revoke) ||
      (method === "POST" && path === issue),
  );
  const response = await transport(host + path, {
    method,
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
    headers: {
      accept: "application/vnd.github+json",
      authorization: "Bearer " + token,
      "content-type": "application/json",
      "user-agent": "OPSENTIS-app-pilot",
      "x-github-api-version": "2022-11-28",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  audit(method, path, response.status);
  if (response.status === 204 || response.status >= 400) {
    await response.body?.cancel();
    return { status: response.status };
  }
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) throw new Error("response exceeds limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return {
    status: response.status,
    data: JSON.parse(Buffer.concat(chunks).toString()),
  };
}

export async function runGitHubAppPilot({
  env = process.env,
  transport = fetch,
  audit = defaultAudit,
  report = console.log,
} = {}) {
  const installation = env.OPSENTIS_GITHUB_INSTALLATION_ID;
  const app = env.OPSENTIS_GITHUB_APP_ID;
  const key = env.OPSENTIS_GITHUB_PRIVATE_KEY;
  assert.ok(/^\d+$/.test(app ?? "") && /^\d+$/.test(installation ?? "") && key);
  const issue = "/app/installations/" + installation + "/access_tokens";
  const send = (method, path, token, body) =>
    request(transport, audit, issue, method, path, token, body);
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned =
    encode({ alg: "RS256", typ: "JWT" }) +
    "." +
    encode({ iat: now - 60, exp: now + 480, iss: app });
  const jwt =
    unsigned +
    "." +
    createSign("RSA-SHA256").update(unsigned).sign(key, "base64url");
  const issued = await send("POST", issue, jwt, {
    repository_ids: [repoId],
    permissions: { metadata: "read" },
  });
  assert.equal(issued.status, 201);
  const token = issued.data.token;
  assert.ok(typeof token === "string" && token.length > 0);
  let revoked = false;
  try {
    const expires = Date.parse(issued.data.expires_at);
    assert.ok(expires > Date.now() && expires <= Date.now() + 3660000);
    assert.ok(
      Object.keys(issued.data.permissions).length === 1 &&
        issued.data.permissions.metadata === "read",
    );
    const before = await send("GET", list, token);
    assert.equal(before.status, 200);
    assert.equal(before.data.total_count, 1);
    assert.equal(before.data.repositories.length, 1);
    assert.equal(before.data.repositories[0].id, repoId);
    const observedAt = new Date().toISOString();
    report(
      "Scope and expiry verified; expiry timestamp: " +
        new Date(expires).toISOString(),
    );
    assert.equal((await send("DELETE", revoke, token)).status, 204);
    revoked = true;
    assert.equal((await send("GET", list, token)).status, 401);
    report("Remote revocation verified");
    return Object.freeze({
      provider: "github-app",
      repositoryId: repoId,
      scope: "metadata:read",
      observedAt,
      tokenRevoked: true,
      simulated: false,
    });
  } finally {
    if (!revoked) {
      const cleanup = await send("DELETE", revoke, token);
      // Never report a failed cleanup as a successful revocation.
      assert.ok(cleanup.status === 204 || cleanup.status === 401);
    }
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runGitHubAppPilot()
    .then(async (observation) => {
      const destination = process.env.OPSENTIS_GITHUB_PILOT_EVIDENCE_FILE;
      if (destination)
        await writeFile(destination, JSON.stringify(observation), {
          mode: 0o600,
          flag: "wx",
        });
    })
    .catch(() => {
      console.error(
        "GitHub App pilot failed; inspect sanitized status records only",
      );
      process.exitCode = 1;
    });
}
