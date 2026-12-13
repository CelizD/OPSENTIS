import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { once } from "node:events";
import { createGithubEgressProxy } from "../scripts/integrations/github-egress-proxy.mjs";
import { intervalMs } from "../scripts/integrations/github-pilot-observer.mjs";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
async function exchange(port, request) {
  const socket = net.createConnection(port, "127.0.0.1");
  await once(socket, "connect");
  const received = [];
  socket.on("data", (chunk) => received.push(chunk));
  socket.write(request);
  await once(socket, "end");
  socket.destroy();
  return Buffer.concat(received).toString();
}
test("rejects non-CONNECT and arbitrary authorities without outbound connection", async () => {
  let calls = 0;
  const logs = [];
  const proxy = createGithubEgressProxy({
    connect: () => {
      calls++;
      throw new Error("unexpected");
    },
    log: (record) => logs.push(record),
  });
  const port = await listen(proxy);
  try {
    for (const target of [
      "example.invalid:443",
      "api.github.com:80",
      "api.github.com:443.evil.invalid",
      "127.0.0.1:443",
    ]) {
      assert.match(
        await exchange(
          port,
          "CONNECT " + target + " HTTP/1.1\r\nHost: " + target + "\r\n\r\n",
        ),
        /403 Forbidden/,
      );
    }
    assert.match(
      await exchange(
        port,
        "GET / HTTP/1.1\r\nHost: api.github.com\r\nConnection: close\r\n\r\n",
      ),
      /405 Method Not Allowed/,
    );
    assert.equal(calls, 0);
    assert.equal(logs.filter((x) => x.event === "denied").length, 5);
    assert.ok(!JSON.stringify(logs).includes("example.invalid"));
  } finally {
    proxy.close();
  }
});
test("authorized CONNECT tunnels bytes and audits destination without payload", async () => {
  const upstream = net.createServer((socket) => socket.pipe(socket));
  const upstreamPort = await listen(upstream);
  const logs = [];
  const proxy = createGithubEgressProxy({
    connect: () => net.createConnection(upstreamPort, "127.0.0.1"),
    log: (record) => logs.push(record),
  });
  const port = await listen(proxy);
  const socket = net.createConnection(port, "127.0.0.1");
  try {
    await once(socket, "connect");
    socket.write(
      "CONNECT api.github.com:443 HTTP/1.1\r\nHost: api.github.com:443\r\n\r\n",
    );
    const [response] = await once(socket, "data");
    assert.match(response.toString(), /200 Connection Established/);
    socket.write("opaque-test-payload");
    const [echo] = await once(socket, "data");
    assert.equal(echo.toString(), "opaque-test-payload");
    socket.destroy();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.ok(
      logs.some(
        (x) =>
          x.event === "connected" &&
          x.host === "api.github.com" &&
          x.port === 443,
      ),
    );
    assert.ok(
      logs.some((x) => x.event === "closed" && x.bytesToUpstream >= 19),
    );
    assert.ok(!JSON.stringify(logs).includes("opaque-test-payload"));
  } finally {
    socket.destroy();
    proxy.close();
    upstream.close();
  }
});
test("poll cadence defaults to six hours and forbids tight or unbounded loops", () => {
  assert.equal(intervalMs(undefined), 21600000);
  assert.equal(intervalMs("3600"), 3600000);
  for (const raw of ["0", "3599", "86401", "invalid", "3600.5"])
    assert.throws(() => intervalMs(raw));
});
