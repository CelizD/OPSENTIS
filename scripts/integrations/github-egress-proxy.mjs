import http from "node:http";
import net from "node:net";
import { pathToFileURL } from "node:url";

const authority = "api.github.com:443";
const defaultLog = (event) =>
  console.log(
    JSON.stringify({
      component: "github-egress",
      at: new Date().toISOString(),
      ...event,
    }),
  );

// TLS is end-to-end. No request bodies, headers, tokens or arbitrary targets are logged.
// The destination is fixed independently of the CONNECT request.
export function createGithubEgressProxy({
  connect = () => net.createConnection({ host: "api.github.com", port: 443 }),
  log = defaultLog,
} = {}) {
  const server = http.createServer(
    { maxHeaderSize: 8192 },
    (_request, response) => {
      log({ event: "denied", reason: "non_connect" });
      response.writeHead(405, { Connection: "close" }).end();
    },
  );
  server.maxConnections = 16;
  server.headersTimeout = 5000;
  server.requestTimeout = 10000;
  server.on("connect", (request, client, head) => {
    if (request.url !== authority) {
      log({ event: "denied", reason: "destination" });
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    const upstream = connect();
    let established = false;
    let ended = false;
    const close = () => {
      if (ended) return;
      ended = true;
      if (established)
        log({
          event: "closed",
          host: "api.github.com",
          port: 443,
          bytesToUpstream: upstream.bytesWritten,
          bytesFromUpstream: upstream.bytesRead,
        });
      else log({ event: "upstream_failed", host: "api.github.com", port: 443 });
      upstream.destroy();
      client.destroy();
    };
    upstream.setTimeout(30000, close);
    client.setTimeout(30000, close);
    client.on("error", close).on("close", close);
    upstream.on("error", close).on("close", close);
    upstream.once("connect", () => {
      if (ended) return;
      established = true;
      log({ event: "connected", host: "api.github.com", port: 443 });
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length) upstream.write(head);
      client.pipe(upstream).pipe(client);
    });
  });
  server.on("clientError", (_error, socket) => socket.destroy());
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  createGithubEgressProxy().listen(8080, "0.0.0.0");
}
