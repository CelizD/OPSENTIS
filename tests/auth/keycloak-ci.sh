#!/bin/sh
set -eu
tmp=$(mktemp -d)
cleanup() {
  docker logs opsentis-idp-ci 2>&1 | tail -40 || true
  docker rm -f opsentis-idp-ci opsentis-auth-redis-ci opsentis-mail-ci >/dev/null 2>&1 || true
  docker network rm opsentis-auth-ci >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1 -keyout "$tmp/tls.key" -out "$tmp/tls.crt" 2>/dev/null
chmod 644 "$tmp/tls.key" "$tmp/tls.crt"
export AUTH_CI_DIR="$tmp"
node --input-type=module <<'JS'
import fs from "node:fs";
import { randomBytes } from "node:crypto";
const realm = JSON.parse(fs.readFileSync("docs/F03/keycloak-client-template.json"));
realm.accessTokenLifespan = 45;
realm.smtpServer = {host:"opsentis-mail-ci",port:"1025",from:"opsentis@example.invalid",auth:"false",ssl:"false",starttls:"false"};
realm.clients[0].redirectUris = ["https://localhost:19302/auth/callback"];
realm.clients[0].webOrigins = ["https://localhost:19302"];
realm.users = [{username:"ci-user", enabled:true, email:"ci@example.invalid", firstName:"CI",lastName:"User",emailVerified:true, requiredActions:["CONFIGURE_TOTP"], credentials:[{type:"password",value:randomBytes(24).toString("hex"),temporary:false}]}];
fs.writeFileSync(process.env.AUTH_CI_DIR+"/password",realm.users[0].credentials[0].value,{mode:0o600});
fs.writeFileSync(process.env.AUTH_CI_DIR+"/realm.json",JSON.stringify(realm));
JS
docker network create opsentis-auth-ci >/dev/null
docker run -d --name opsentis-mail-ci --network opsentis-auth-ci -p 127.0.0.1:18025:8025 axllent/mailpit:v1.27.0 >/dev/null
docker run -d --name opsentis-idp-ci --network opsentis-auth-ci -p 127.0.0.1:18443:8443 -v "$tmp/realm.json:/opt/keycloak/data/import/realm.json:ro" -v "$tmp/tls.crt:/tls.crt:ro" -v "$tmp/tls.key:/tls.key:ro" quay.io/keycloak/keycloak:26.8.2 start-dev --import-realm --hostname=https://localhost:18443 --https-certificate-file=/tls.crt --https-certificate-key-file=/tls.key >/dev/null
redis_password=$(openssl rand -hex 24)
docker run -d --name opsentis-auth-redis-ci -p 127.0.0.1:16379:6379 redis:7 redis-server --requirepass "$redis_password" >/dev/null
export REDIS_URL="redis://:$redis_password@127.0.0.1:16379"
export NODE_EXTRA_CA_CERTS="$tmp/tls.crt"
export OIDC_ISSUER=https://localhost:18443/realms/opsentis
export OIDC_CLIENT_ID=opsentis
export OIDC_REDIRECT_URI=https://localhost:19302/auth/callback
export OIDC_SESSION_KEYRING_FILE="$tmp/session-keyring.json"
node --input-type=module <<'JS'
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
writeFileSync(process.env.OIDC_SESSION_KEYRING_FILE,JSON.stringify({active:"ci",keys:[{id:"ci",key:randomBytes(32).toString("hex"),expiresAt:Math.floor(Date.now()/1000)+3600}]}),{mode:0o600});
JS
for i in $(seq 1 90); do
  if curl -fsS --cacert "$tmp/tls.crt" "$OIDC_ISSUER/.well-known/openid-configuration" >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -fsS --cacert "$tmp/tls.crt" "$OIDC_ISSUER/.well-known/openid-configuration" >/dev/null
node tests/auth/keycloak-ci.mjs
