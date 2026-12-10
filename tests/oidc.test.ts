import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  beginLogin,
  oidcConfig,
  validateIdToken,
} from "../apps/api/src/auth/oidc.js";

const config = {
  issuer: "https://id.example/realms/opsentis",
  clientId: "opsentis",
  redirectUri: "https://app.example/auth/callback",
};
const now = 1000000;
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const jwk = publicKey.export({ format: "jwk" });
const keys = [
  { kid: "test", kty: "RSA", n: jwk.n!, e: jwk.e!, alg: "RS256", use: "sig" },
];
const claims = {
  iss: config.issuer,
  aud: config.clientId,
  sub: "test-user",
  nonce: "nonce",
  iat: now - 1,
  exp: now + 299,
  acr: "2",
};
function token(
  overrides: Record<string, unknown> = {},
  header = { alg: "RS256", kid: "test" },
) {
  const input = [header, { ...claims, ...overrides }]
    .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
    .join(".");
  return (
    input +
    "." +
    sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")
  );
}
describe("OIDC primitives (synthetic signed tokens, not provider E2E)", () => {
  it("requires complete HTTPS configuration", () => {
    expect(oidcConfig({})).toBeUndefined();
    expect(() => oidcConfig({ OIDC_ISSUER: "http://id.example" })).toThrow();
    expect(() => oidcConfig({ OIDC_ISSUER: config.issuer })).toThrow();
    expect(
      oidcConfig({
        OIDC_ISSUER: config.issuer,
        OIDC_CLIENT_ID: config.clientId,
        OIDC_REDIRECT_URI: config.redirectUri,
      }),
    ).toEqual(config);
  });
  it("generates unique state, nonce and S256 challenge", () => {
    const a = beginLogin(config),
      b = beginLogin(config);
    expect(a.state.state).not.toBe(b.state.state);
    expect(a.state.nonce).not.toBe(b.state.nonce);
    expect(a.state.verifier).not.toBe(b.state.verifier);
    const query = new URL(a.url).searchParams;
    expect(query.get("code_challenge")).toBe(
      createHash("sha256").update(a.state.verifier).digest("base64url"),
    );
    expect(query.get("code_challenge_method")).toBe("S256");
    expect(query.get("acr_values")).toBe("2");
    expect(a.url).not.toContain(a.state.verifier);
  });
  it("accepts valid signed identity", () => {
    expect(validateIdToken(token(), keys, config, "nonce", now)).toEqual({
      issuer: config.issuer,
      subject: "test-user",
      expiresAt: now + 299,
      acr: "2",
    });
  });
  it.each([
    { iss: "https://other.example" },
    { aud: "other" },
    { aud: ["opsentis", "other"] },
    { azp: "other" },
    { nonce: "other" },
    { exp: now },
    { iat: now + 60 },
    { nbf: now + 1 },
    { exp: now + 601 },
    { acr: "1" },
    { acr: undefined },
    { sub: "" },
  ])("rejects invalid claims %j", (override) => {
    expect(() =>
      validateIdToken(token(override), keys, config, "nonce", now),
    ).toThrow();
  });
  it("rejects wrong signing key, tampering and unsafe algorithm", () => {
    expect(() => validateIdToken(token(), [], config, "nonce", now)).toThrow();
    expect(() =>
      validateIdToken(
        token().replace(/\.[^.]+$/, ".AAAA"),
        keys,
        config,
        "nonce",
        now,
      ),
    ).toThrow();
    expect(() =>
      validateIdToken(
        token({}, { alg: "none", kid: "test" }),
        keys,
        config,
        "nonce",
        now,
      ),
    ).toThrow();
    expect(() =>
      validateIdToken(token(), [...keys, ...keys], config, "nonce", now),
    ).toThrow();
  });
});
