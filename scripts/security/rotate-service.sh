#!/bin/sh
set -eu
umask 077
: "${ROTATE_TENANT:?}" "${ROTATE_ACCOUNT:?}" "${ROTATE_PREVIOUS_DIGEST:?}" "${ROTATE_STAGED_FILE:?}"
case "$ROTATE_STAGED_FILE" in /*) ;; *) exit 1;; esac
base=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
ROTATE_NEXT_DIGEST=$(node "$base/packages/db/admin/generate-service-token.mjs" "$ROTATE_STAGED_FILE")
export ROTATE_NEXT_DIGEST
# The backing DB mutation and audit event share a transaction. No automatic
# promotion: the operator must deliver the staged file through the secret store.
if ! psql -X -q -f "$base/packages/db/admin/rotate-service.sql"; then
  echo "Rotation rejected; quarantine staged file" >&2
  exit 1
fi
echo "Rotation committed; deliver staged credential securely"
