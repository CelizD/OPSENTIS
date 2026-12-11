import { randomBytes, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
try {
  const path = process.argv[2];
  if (!path || process.argv.length !== 3) throw new Error();
  const token = randomBytes(32).toString("base64url");
  writeFileSync(path, token + "\n", { mode: 0o600, flag: "wx" });
  // Only the non-bearer digest is written to stdout.
  process.stdout.write(createHash("sha256").update(token).digest("hex") + "\n");
} catch {
  process.stderr.write("Credential generation failed\n");
  process.exitCode = 1;
}
