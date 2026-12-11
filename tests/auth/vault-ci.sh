#!/bin/sh
set -eu
umask 077
tmp=$(mktemp -d)
name=opsentis-vault-ci
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT HUP INT TERM
root=$(openssl rand -hex 32)
docker run -d --name "$name" -e VAULT_DEV_ROOT_TOKEN_ID="$root" -e VAULT_DEV_LISTEN_ADDRESS=0.0.0.0:8200 hashicorp/vault:1.20.4 server -dev >/dev/null
vault_root() { docker exec -i -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN="$root" "$name" vault "$@"; }
for i in $(seq 1 30); do
  if vault_root status >/dev/null 2>&1; then break; fi
  sleep 1
done
vault_root status >/dev/null
vault_root policy write opsentis-api - >/dev/null <<'POLICY'
path "secret/data/opsentis/api" { capabilities = ["read"] }
POLICY
node --input-type=module -e 'import {randomBytes} from "node:crypto"; console.log(JSON.stringify({active:"vault",keys:[{id:"vault",key:randomBytes(32).toString("hex"),expiresAt:Math.floor(Date.now()/1000)+600}]}))' > "$tmp/keyring"
# Pass material over stdin, not command arguments or logs.
node -e 'const fs=require("fs");console.log(JSON.stringify({keyring:fs.readFileSync(process.argv[1],"utf8").trim()}))' "$tmp/keyring" | vault_root kv put secret/opsentis/api - >/dev/null
vault_root kv put secret/opsentis/worker marker=synthetic >/dev/null
token=$(vault_root token create -policy=opsentis-api -no-default-policy -ttl=5m -field=token)
vault_api() { docker exec -i -e VAULT_ADDR=http://127.0.0.1:8200 -e VAULT_TOKEN="$token" "$name" vault "$@"; }
vault_api kv get -field=keyring secret/opsentis/api > "$tmp/read"
if vault_api kv get secret/opsentis/worker >/dev/null 2>&1; then exit 1; fi
OIDC_SESSION_KEYRING_FILE="$tmp/read" node --input-type=module <<'JS'
import {secretValue} from "./packages/config/dist/index.js";
import {SessionKeyring} from "./apps/api/dist/auth/session-crypto.js";
const ring=new SessionKeyring(secretValue(process.env,"OIDC_SESSION_KEYRING"));
const value={identity:{issuer:"https://synthetic.invalid",subject:"fixture",expiresAt:Math.floor(Date.now()/1000)+100,acr:"2"},refreshToken:"synthetic"};
if(ring.open(ring.seal(value,"fixture"),"fixture").refreshToken!=="synthetic")process.exit(1);
JS
vault_root token revoke "$token" >/dev/null
if vault_api kv get secret/opsentis/api >/dev/null 2>&1; then exit 1; fi
echo "Vault scoped read, runtime keyring and token revocation passed"
