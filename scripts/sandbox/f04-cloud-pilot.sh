#!/usr/bin/env bash
# Dedicated, headless F04 sandbox on a Linux cloud VM. Never use on production.
set -euo pipefail
umask 077
repo="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
state="$HOME/.config/opsentis-f04-cloud"
config="$state/sandbox.env"
key="$state/pilot.pem"
project=opsentis-f04-cloud
die() { printf 'F04 cloud sandbox: %s\n' "$*" >&2; exit 1; }
# Dotenv interpolation and Docker bind mounts are intentionally limited to simple paths.
[[ "$state" =~ ^/[a-zA-Z0-9._/-]+$ ]] || die "use a simple absolute Linux home path"
[[ "$(realpath -m "$state")/" != "$repo/"* ]] || die "state must be outside the repository"
[[ ! -L "$HOME/.config" && ! -L "$state" ]] || die "state must not be a symlink"
private_state() {
  [[ -d "$state" && "$(stat -c '%a' "$state")" == 700 ]] || die "state directory must be private (0700)"
}
uuid() { [[ "$1" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; }
init() {
  [[ $# == 2 && "$1" =~ ^[0-9]+$ && "$2" =~ ^[0-9]+$ ]] || die "init requires App ID and installation ID (numeric)"
  mkdir -p -- "$state"
  private_state
  [[ ! -e "$config" && ! -L "$config" ]] || die "config already exists; refusing to overwrite"
  # noclobber avoids replacing an existing configuration, even on concurrent init.
  (
    set -o noclobber
    {
      for name in POSTGRES_PASSWORD API_DB_PASSWORD WORKER_DB_PASSWORD MIGRATION_DB_PASSWORD SYNC_DB_PASSWORD REDIS_API_PASSWORD REDIS_WORKER_PASSWORD; do
        password="$(openssl rand -hex 24)"
        [[ "$password" =~ ^[a-f0-9]{48}$ ]] || die "failed to generate password"
        printf '%s=%s\n' "$name" "$password"
      done
      printf 'OPSENTIS_GITHUB_APP_ID=%s\nOPSENTIS_GITHUB_INSTALLATION_ID=%s\n' "$1" "$2"
      printf 'OPSENTIS_GITHUB_PRIVATE_KEY_FILE=%s\n' "$key"
      for name in GITHUB_PILOT_TENANT_ID GITHUB_PILOT_PROJECT_ID GITHUB_PILOT_ENVIRONMENT_ID GITHUB_PILOT_BINDING_ID; do
        printf '%s=%s\n' "$name" "$(cat /proc/sys/kernel/random/uuid)"
      done
      printf 'GITHUB_PILOT_MODE=real\nGITHUB_PILOT_INTERVAL_SECONDS=21600\n'
    } > "$config"
  )
  printf 'Sandbox configuration created; place the authorized PEM at %s (UID 1000, mode 0600).\n' "$key"
}
value() {
  local result
  result="$(sed -n "s/^$1=//p" "$config")"
  [[ -n "$result" && "$result" != *$'\n'* ]] || die "missing or duplicate config field: $1"
  printf '%s' "$result"
}
validate() {
  private_state
  [[ -f "$config" && ! -L "$config" && "$(stat -c '%a' "$config")" == 600 ]] || die "private configuration required (0600)"
  [[ "$(wc -l < "$config")" -eq 16 ]] || die "unexpected configuration fields"
  tenant="$(value GITHUB_PILOT_TENANT_ID)"
  project_id="$(value GITHUB_PILOT_PROJECT_ID)"
  environment_id="$(value GITHUB_PILOT_ENVIRONMENT_ID)"
  binding="$(value GITHUB_PILOT_BINDING_ID)"
  for id in "$tenant" "$project_id" "$environment_id" "$binding"; do uuid "$id" || die "invalid binding UUID"; done
  [[ "$(value GITHUB_PILOT_MODE)" == real && "$(value OPSENTIS_GITHUB_PRIVATE_KEY_FILE)" == "$key" ]] || die "unexpected pilot config"
  [[ "$(value OPSENTIS_GITHUB_APP_ID)" =~ ^[0-9]+$ && "$(value OPSENTIS_GITHUB_INSTALLATION_ID)" =~ ^[0-9]+$ ]] || die "invalid App identifiers"
  local password seen="" name
  for name in POSTGRES_PASSWORD API_DB_PASSWORD WORKER_DB_PASSWORD MIGRATION_DB_PASSWORD SYNC_DB_PASSWORD REDIS_API_PASSWORD REDIS_WORKER_PASSWORD; do
    password="$(value "$name")"
    [[ "$password" =~ ^[a-f0-9]{48}$ && "$seen" != *":$password:"* ]] || die "invalid or repeated sandbox password"
    seen="$seen:$password:"
  done
  interval="$(value GITHUB_PILOT_INTERVAL_SECONDS)"
  [[ "$interval" =~ ^[0-9]{4,5}$ && "$interval" -ge 3600 && "$interval" -le 86400 ]] || die "invalid observation interval"
  # Use a local VM daemon, a fixed project and an explicit private env file; inherited Compose/Docker variables cannot override them.
  cmd=(env -i "PATH=$PATH" "HOME=$HOME" docker --host unix:///var/run/docker.sock compose --project-name "$project" --env-file "$config" -f "$repo/compose.yaml" -f "$repo/compose.github-pilot.yaml" -f "$repo/compose.f04-cloud.yaml")
}
compose() { "${cmd[@]}" "$@"; }
db() { compose exec -T db psql -X -v ON_ERROR_STOP=1 -U opsentis -d opsentis -v t="$tenant" -v p="$project_id" -v e="$environment_id" -v b="$binding" -v interval="$interval" "$@"; }
provision() {
  # Idempotent only for this explicitly generated fixture; never re-enable a revoked binding.
  db <<'SQL'
BEGIN;
INSERT INTO opsentis.organizations(id,slug,name) VALUES (:'t','f04-cloud-sandbox','F04 cloud sandbox') ON CONFLICT DO NOTHING;
INSERT INTO opsentis.projects(tenant_id,id,slug,name) VALUES (:'t',:'p','github-cloud-pilot','GitHub cloud pilot') ON CONFLICT DO NOTHING;
INSERT INTO opsentis.environments(tenant_id,id,project_id,slug) VALUES (:'t',:'e',:'p','sandbox') ON CONFLICT DO NOTHING;
INSERT INTO opsentis.github_pilot_bindings(tenant_id,id,project_id,environment_id,repository_id,enabled,simulated) VALUES (:'t',:'b',:'p',:'e',1490676404,true,false) ON CONFLICT DO NOTHING;
-- Fail/rollback on a conflict or existing disabled/archived binding rather than reassigning or re-enabling it.
SELECT 1 / (count(*)=1)::int AS binding_verified
FROM opsentis.github_pilot_bindings b
JOIN opsentis.environments e ON (e.tenant_id,e.project_id,e.id)=(b.tenant_id,b.project_id,b.environment_id)
JOIN opsentis.projects p ON (p.tenant_id,p.id)=(b.tenant_id,b.project_id)
JOIN opsentis.organizations t ON t.id=b.tenant_id
WHERE b.tenant_id=:'t' AND b.id=:'b' AND b.project_id=:'p' AND b.environment_id=:'e'
AND b.repository_id=1490676404 AND b.enabled AND NOT b.simulated
AND t.slug='f04-cloud-sandbox' AND p.slug='github-cloud-pilot' AND e.slug='sandbox'
AND p.archived_at IS NULL AND e.archived_at IS NULL;
COMMIT;
SQL
}
check() {
  compose ps --status running
  for service in db github-egress github-observer github-importer; do
    [[ -n "$(compose ps --status running -q "$service")" ]] || die "$service is not running"
  done
  db <<'SQL'
SELECT revision, observed_at, simulated FROM opsentis.github_pilot_bindings
WHERE tenant_id=:'t' AND id=:'b' AND enabled;
SELECT 1 / (count(*)=1)::int AS publication_verified FROM opsentis.github_pilot_bindings b
WHERE b.tenant_id=:'t' AND b.id=:'b' AND b.enabled AND NOT b.simulated AND b.revision>=1
AND b.observed_at >= now()-make_interval(secs => :'interval'::integer+600)
AND b.revision=(SELECT count(*) FROM opsentis.audit_events a WHERE a.tenant_id=b.tenant_id
AND a.resource_id=b.id AND a.action='integration.sync_automatic' AND a.event_result='success');
SQL
  local logs
  logs="$(compose logs --no-log-prefix --tail 200 github-egress)"
  printf '%s\n' "$logs" | grep '"event":"connected","host":"api.github.com","port":443'
  printf '%s\n' "$logs" | grep '"event":"closed","host":"api.github.com","port":443'
  printf 'F04 cloud sandbox: real publication and egress records present.\n'
}
case "${1:-}" in
  init) shift; init "$@" ;;
  deploy)
    [[ $# == 2 && "$2" == --confirm-dedicated-sandbox ]] || die "deploy requires --confirm-dedicated-sandbox"
    validate
    [[ -f "$key" && -s "$key" && ! -L "$key" && "$(stat -c '%a:%u' "$key")" == 600:1000 ]] || die "authorized PEM must be a regular private file (0600, UID 1000)"
    (cd "$repo" && sha256sum -c SHA256SUMS --quiet)
    compose config --quiet
    compose up -d --build --wait sync
    provision
    compose up -d --build --wait github-egress github-observer github-importer
    printf 'Sandbox processes started; use check after the first observation is published.\n'
    ;;
  check) [[ $# == 1 ]] || die "unexpected arguments"; validate; check ;;
  status) [[ $# == 1 ]] || die "unexpected arguments"; validate; compose ps -a ;;
  stop) [[ $# == 1 ]] || die "unexpected arguments"; validate; compose stop github-observer github-importer github-egress sync db ;;
  *) die "usage: init APP_ID INSTALLATION_ID | deploy --confirm-dedicated-sandbox | check | status | stop" ;;
esac
