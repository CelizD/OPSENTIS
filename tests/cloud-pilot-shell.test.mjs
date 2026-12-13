import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  statSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = "scripts/sandbox/f04-cloud-pilot.sh";
function withHome(check) {
  const home = mkdtempSync(join(tmpdir(), "opsentis-cloud-test-"));
  const state = join(home, ".config", "opsentis-f04-cloud");
  const run = (...args) =>
    spawnSync("bash", [script, ...args], {
      env: { ...process.env, HOME: home },
      encoding: "utf8",
    });
  try {
    check(run, state);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
test("cloud init generates isolated private configuration and never overwrites it", () =>
  withHome((run, state) => {
    assert.equal(run("init", "123", "456").status, 0);
    const file = join(state, "sandbox.env");
    const content = readFileSync(file, "utf8");
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(statSync(state).mode & 0o777, 0o700);
    const passwords = [...content.matchAll(/_PASSWORD=([a-f0-9]{48})/g)].map(
      (m) => m[1],
    );
    assert.equal(passwords.length, 7);
    assert.equal(new Set(passwords).size, 7);
    assert.match(content, /GITHUB_PILOT_MODE=real/);
    assert.equal(run("init", "123", "789").status, 1);
    assert.equal(readFileSync(file, "utf8"), content);
  }));
test("cloud init rejects invalid identifiers and does not create configuration", () =>
  withHome((run, state) => {
    assert.equal(run("init", "invalid", "456").status, 1);
    assert.equal(existsSync(state), false);
  }));
test("cloud deployment requires explicit dedicated sandbox and private PEM before Docker", () =>
  withHome((run) => {
    assert.equal(run("init", "123", "456").status, 0);
    assert.match(run("deploy").stderr, /--confirm-dedicated-sandbox/);
    const result = run("deploy", "--confirm-dedicated-sandbox");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /authorized PEM/);
  }));
