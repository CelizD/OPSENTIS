#!/bin/sh
set -eu
api() { docker compose exec -T -e REDISCLI_AUTH="$REDIS_API_PASSWORD" redis redis-cli --user api "$@"; }
worker() { docker compose exec -T -e REDISCLI_AUTH="$REDIS_WORKER_PASSWORD" redis redis-cli --user worker "$@"; }
api SET oidc:acl-probe synthetic | grep -x OK
worker GET oidc:acl-probe | grep NOPERM
api GET bull:opsentis-sandbox:meta | grep NOPERM
api CONFIG GET '*' | grep NOPERM
worker CONFIG GET '*' | grep NOPERM
docker compose exec -T redis redis-cli ping | grep NOAUTH
api DEL oidc:acl-probe | grep -x 1
docker compose exec -T api node --input-type=module <<'JS'
import {createHmac,randomBytes} from "node:crypto";
import ioredis from "./apps/api/node_modules/ioredis/built/index.js";
const Redis=ioredis.Redis;
import {verifyWebhook} from "./packages/config/dist/webhook.js";
const redis=new Redis(process.env.REDIS_URL);
try {
 const now=Math.floor(Date.now()/1000), key={key:randomBytes(32),expiresAt:now+300};
 const integration="10000000-0000-0000-0000-000000000001", timestamp=String(now),nonce=randomBytes(20).toString("base64url"),body=Buffer.from("synthetic");
 const signature=createHmac("sha256",key.key).update(integration+"."+timestamp+"."+nonce+".").update(body).digest("hex");
 const input={integration,timestamp,nonce,body,signature};
 const results=await Promise.allSettled([verifyWebhook(input,key,redis),verifyWebhook(input,key,redis)]);
 if(results.filter(x=>x.status==="fulfilled").length!==1)throw new Error("Replay boundary failed");
}finally{redis.disconnect();}
JS
