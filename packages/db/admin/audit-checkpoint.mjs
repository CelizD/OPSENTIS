// Offline signed checkpoint: the signing key and checkpoint must be isolated from DB administrators.
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const [mode, keyFile, checkpoint, snapshotFile] = process.argv.slice(2);
try {
  const snapshot = JSON.parse(readFileSync(snapshotFile, "utf8"));
  if (
    !/^[a-f0-9-]{36}$/.test(snapshot.tenant) ||
    !Number.isSafeInteger(snapshot.count) ||
    snapshot.count < 0 ||
    !/^[a-f0-9]{64}$/.test(snapshot.digest) ||
    !Number.isFinite(Date.parse(snapshot.cutoff))
  )
    throw new Error();
  const canonical = JSON.stringify([
    snapshot.tenant,
    snapshot.cutoff,
    snapshot.count,
    snapshot.digest,
  ]);
  if (mode === "sign") {
    const key = createPrivateKey(readFileSync(keyFile));
    if (key.asymmetricKeyType !== "ed25519") throw new Error();
    writeFileSync(
      checkpoint,
      JSON.stringify({
        canonical,
        signature: sign(null, Buffer.from(canonical), key).toString(
          "base64url",
        ),
      }),
      { flag: "wx", mode: 0o600 },
    );
  } else if (mode === "verify") {
    const key = createPublicKey(readFileSync(keyFile));
    const saved = JSON.parse(readFileSync(checkpoint, "utf8"));
    if (
      key.asymmetricKeyType !== "ed25519" ||
      saved.canonical !== canonical ||
      !verify(
        null,
        Buffer.from(saved.canonical),
        key,
        Buffer.from(saved.signature, "base64url"),
      )
    )
      throw new Error();
  } else throw new Error();
  console.log("Audit checkpoint verified operation");
} catch {
  console.error("Audit checkpoint rejected");
  process.exitCode = 1;
}
