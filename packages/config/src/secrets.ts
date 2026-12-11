import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

// The runtime receives a read-only, workload-scoped file from its secret provider.
export function secretValue(
  env: NodeJS.ProcessEnv,
  name: string,
): string | undefined {
  const direct = env[name];
  const path = env[name + "_FILE"];
  if (!path) return direct;
  if (direct) throw new Error("Ambiguous secret source");
  let fd: number | undefined;
  try {
    fd = openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    const stat = fstatSync(fd);
    if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.size > 65536)
      throw new Error("Unsafe secret file");
    const buffer = Buffer.alloc(65537);
    let length = 0;
    while (length < buffer.length) {
      const n = readSync(fd, buffer, length, buffer.length - length, null);
      if (!n) break;
      length += n;
    }
    if (!length || length > 65536) throw new Error("Invalid secret");
    return buffer
      .subarray(0, length)
      .toString("utf8")
      .replace(/\r?\n$/, "");
  } catch {
    throw new Error("Secret unavailable");
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
