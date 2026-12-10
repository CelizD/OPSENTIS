import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";

export type OidcConfig = {
  issuer: string;
  clientId: string;
  redirectUri: string;
};
export type LoginState = {
  state: string;
  verifier: string;
  nonce: string;
  startedAt: number;
};
export type Identity = {
  issuer: string;
  subject: string;
  expiresAt: number;
  acr: string | null;
  authTime?: number;
};
type Jwk = {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
  use?: string;
};

function httpsUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("HTTPS endpoint required");
  return url;
}
export function oidcConfig(env: NodeJS.ProcessEnv): OidcConfig | undefined {
  if (!env.OIDC_ISSUER && !env.OIDC_CLIENT_ID && !env.OIDC_REDIRECT_URI)
    return undefined;
  const issuer = httpsUrl(env.OIDC_ISSUER ?? "").href.replace(/\/$/, "");
  const redirectUri = httpsUrl(env.OIDC_REDIRECT_URI ?? "").href;
  const clientId = env.OIDC_CLIENT_ID ?? "";
  if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(clientId))
    throw new Error("Invalid OIDC client");
  return { issuer, redirectUri, clientId };
}
const random = () => randomBytes(32).toString("base64url");
export function beginLogin(config: OidcConfig) {
  const state: LoginState = {
    state: random(),
    verifier: random(),
    nonce: random(),
    startedAt: Date.now(),
  };
  const url = new URL(config.issuer + "/protocol/openid-connect/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    prompt: "login",
    max_age: "300",
    scope: "openid",
    state: state.state,
    nonce: state.nonce,
    code_challenge: createHash("sha256")
      .update(state.verifier)
      .digest("base64url"),
    code_challenge_method: "S256",
    acr_values: "2",
    claims: JSON.stringify({
      id_token: { acr: { essential: true, values: ["2"] } },
    }),
  }).toString();
  return { state, url: url.href };
}
function parsePart(part: string): Record<string, unknown> {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error("Invalid JWT");
  const obj: unknown = JSON.parse(
    Buffer.from(part, "base64url").toString("utf8"),
  );
  if (!obj || typeof obj !== "object" || Array.isArray(obj))
    throw new Error("Invalid JWT");
  return obj as Record<string, unknown>;
}
export function validateIdToken(
  token: string,
  keys: Jwk[],
  config: OidcConfig,
  nonce: string | undefined,
  now = Math.floor(Date.now() / 1000),
): Identity {
  if (typeof token !== "string" || token.length > 16384)
    throw new Error("Invalid JWT");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWT");
  const [h, p, s] = parts as [string, string, string];
  const header = parsePart(h),
    claims = parsePart(p);
  if (
    header.alg !== "RS256" ||
    typeof header.kid !== "string" ||
    header.crit !== undefined ||
    !/^[A-Za-z0-9_-]+$/.test(s)
  )
    throw new Error("Invalid JWT algorithm");
  const matches = keys.filter(
    (k) =>
      k.kid === header.kid &&
      k.kty === "RSA" &&
      (!k.alg || k.alg === "RS256") &&
      (!k.use || k.use === "sig"),
  );
  if (matches.length !== 1) throw new Error("Unknown signing key");
  const key = createPublicKey({ key: matches[0]!, format: "jwk" });
  if (
    (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 ||
    !verify(
      "RSA-SHA256",
      Buffer.from(h + "." + p),
      key,
      Buffer.from(s, "base64url"),
    )
  )
    throw new Error("Invalid signature");
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    claims.iss !== config.issuer ||
    !audience.includes(config.clientId) ||
    audience.some((a) => typeof a !== "string") ||
    (audience.length > 1 && claims.azp !== config.clientId) ||
    (claims.azp !== undefined && claims.azp !== config.clientId) ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 255 ||
    typeof claims.exp !== "number" ||
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= now ||
    typeof claims.iat !== "number" ||
    !Number.isSafeInteger(claims.iat) ||
    claims.iat > now + 30 ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > 600 ||
    (claims.nbf !== undefined &&
      (typeof claims.nbf !== "number" || claims.nbf > now)) ||
    (nonce !== undefined && claims.nonce !== nonce)
  )
    throw new Error("Invalid JWT claims");
  // Require provider-configured MFA for every sandbox login, stricter than privileged-only.
  if (claims.acr !== "2") throw new Error("MFA required");
  return {
    issuer: config.issuer,
    subject: claims.sub,
    expiresAt: claims.exp,
    acr: "2",
    ...(typeof claims.auth_time === "number" &&
    Number.isSafeInteger(claims.auth_time) &&
    claims.auth_time <= now
      ? { authTime: claims.auth_time }
      : {}),
  };
}
async function providerJson(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("OIDC provider rejected request");
  const body = await response.text();
  if (body.length > 65536) throw new Error("OIDC response too large");
  return JSON.parse(body);
}
export async function exchangeCode(
  config: OidcConfig,
  code: string,
  state: LoginState,
): Promise<ProviderSession> {
  const tokens = await providerJson(
    config.issuer + "/protocol/openid-connect/token",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        code,
        code_verifier: state.verifier,
      }),
    },
  );
  const jwks = await providerJson(
    config.issuer + "/protocol/openid-connect/certs",
  );
  if (!Array.isArray(jwks.keys)) throw new Error("Invalid JWKS");
  return {
    identity: validateIdToken(tokens.id_token, jwks.keys, config, state.nonce),
    refreshToken: checkedRefresh(tokens.refresh_token),
  };
}

export type ProviderSession = { identity: Identity; refreshToken: string };
function checkedRefresh(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 16384)
    throw new Error("Invalid refresh token");
  return value;
}
export async function renewSession(
  config: OidcConfig,
  previous: ProviderSession,
): Promise<ProviderSession> {
  const tokens = await providerJson(
    config.issuer + "/protocol/openid-connect/token",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: config.clientId,
        refresh_token: previous.refreshToken,
      }),
    },
  );
  const jwks = await providerJson(
    config.issuer + "/protocol/openid-connect/certs",
  );
  if (!Array.isArray(jwks.keys)) throw new Error("Invalid JWKS");
  const identity = validateIdToken(
    tokens.id_token,
    jwks.keys,
    config,
    undefined,
  );
  const refreshToken = checkedRefresh(tokens.refresh_token);
  if (
    identity.subject !== previous.identity.subject ||
    refreshToken === previous.refreshToken
  )
    throw new Error("Invalid refresh rotation");
  if (previous.identity.authTime !== undefined)
    identity.authTime = previous.identity.authTime;
  else delete identity.authTime;
  return { identity, refreshToken };
}
export async function revokeProviderSession(
  config: OidcConfig,
  session: ProviderSession,
): Promise<void> {
  const response = await fetch(
    config.issuer + "/protocol/openid-connect/logout",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        refresh_token: session.refreshToken,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw new Error("Provider logout failed");
}
