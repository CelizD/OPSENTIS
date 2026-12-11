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
# Different redis:7 image variants provide different privilege-drop tools.
# Never start the server as root if none is available.
if [ "$(id -u)" -ne 0 ]; then
  exec redis-server --appendonly yes --aclfile /tmp/opsentis.acl
elif command -v gosu >/dev/null 2>&1; then
  exec gosu redis redis-server --appendonly yes --aclfile /tmp/opsentis.acl
elif command -v su-exec >/dev/null 2>&1; then
  exec su-exec redis redis-server --appendonly yes --aclfile /tmp/opsentis.acl
elif command -v setpriv >/dev/null 2>&1; then
  exec setpriv --reuid="$(id -u redis)" --regid="$(id -g redis)" --clear-groups redis-server --appendonly yes --aclfile /tmp/opsentis.acl
elif command -v su >/dev/null 2>&1; then
  exec su -s /bin/sh redis -c 'exec redis-server --appendonly yes --aclfile /tmp/opsentis.acl'
fi
echo "No supported Redis privilege-drop tool" >&2
exit 1
