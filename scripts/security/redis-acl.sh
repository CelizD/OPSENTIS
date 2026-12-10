#!/bin/sh
set -eu
umask 077
: "${REDIS_API_PASSWORD:?}" "${REDIS_WORKER_PASSWORD:?}"
for password in "$REDIS_API_PASSWORD" "$REDIS_WORKER_PASSWORD"; do
  case "$password" in *[!a-zA-Z0-9]*) exit 1;; esac
  test "${#password}" -ge 24
done
test "$REDIS_API_PASSWORD" != "$REDIS_WORKER_PASSWORD"
api=$(printf %s "$REDIS_API_PASSWORD" | sha256sum | cut -d ' ' -f1)
worker=$(printf %s "$REDIS_WORKER_PASSWORD" | sha256sum | cut -d ' ' -f1)
cat > /tmp/opsentis.acl <<ACL
user default off
user api on #$api ~oidc:* ~webhook:* +ping +info +client|setname +client|setinfo +get +getdel +set +del +incr +expire +zadd +zrem +zcard +zrange +zrangebyscore +zremrangebyscore +time +eval
user worker on #$worker ~bull:opsentis-sandbox:* &bull:opsentis-sandbox:* +@all -@admin -@dangerous +info +client|setname +client|setinfo +eval +evalsha +script|load +script|exists +select
ACL
chown redis:redis /tmp/opsentis.acl /data
exec gosu redis redis-server --appendonly yes --aclfile /tmp/opsentis.acl
