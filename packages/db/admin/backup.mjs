import { readFile, writeFile, stat } from "node:fs/promises";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
const [mode, input, output] = process.argv.slice(2);
const key = process.env.BACKUP_KEY_HEX;
if (
  !/^[0-9a-f]{64}$/i.test(key ?? "") ||
  !["encrypt", "decrypt"].includes(mode) ||
  !input ||
  !output
)
  throw new Error("Require 256-bit key, mode and files");
if ((await stat(input)).size > 64 * 1024 * 1024)
  throw new Error("Sandbox backup limit 64 MiB");
const bytes = await readFile(input);
const secret = Buffer.from(key, "hex");
const magic = Buffer.from("OPS1");
let result;
if (mode === "encrypt") {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret, iv);
  c.setAAD(magic);
  const encrypted = Buffer.concat([c.update(bytes), c.final()]);
  result = Buffer.concat([magic, iv, c.getAuthTag(), encrypted]);
} else {
  if (bytes.length < 32 || !bytes.subarray(0, 4).equals(magic))
    throw new Error("Invalid backup");
  const c = createDecipheriv("aes-256-gcm", secret, bytes.subarray(4, 16));
  c.setAAD(magic);
  c.setAuthTag(bytes.subarray(16, 32));
  result = Buffer.concat([c.update(bytes.subarray(32)), c.final()]);
}
await writeFile(output, result, { flag: "wx", mode: 0o600 });
