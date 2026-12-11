-- Run as authorized sandbox operator, not the API or worker.
-- The caller provides only digests, never bearer credentials.
\set ON_ERROR_STOP on
\getenv tenant ROTATE_TENANT
\getenv account ROTATE_ACCOUNT
\getenv previous ROTATE_PREVIOUS_DIGEST
\getenv next ROTATE_NEXT_DIGEST
BEGIN;
\o /dev/null
SELECT set_config('opsentis.rotation.tenant', :'tenant', true),
       set_config('opsentis.rotation.account', :'account', true),
       set_config('opsentis.rotation.previous', :'previous', true),
       set_config('opsentis.rotation.next', :'next', true);
\o
DO $$
DECLARE changed integer;
BEGIN
  IF current_setting('opsentis.rotation.previous') = current_setting('opsentis.rotation.next')
     OR current_setting('opsentis.rotation.next') !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid rotation';
  END IF;
  UPDATE opsentis.service_accounts
    SET token_digest = current_setting('opsentis.rotation.next'), expires_at = now() + interval '24 hours'
    WHERE tenant_id = current_setting('opsentis.rotation.tenant')::uuid
      AND id = current_setting('opsentis.rotation.account')::uuid
      AND token_digest = current_setting('opsentis.rotation.previous')
      AND revoked_at IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'Rotation rejected'; END IF;
  INSERT INTO opsentis.audit_events(tenant_id,actor_kind,action,resource_id,correlation_id)
    VALUES(current_setting('opsentis.rotation.tenant')::uuid,'system','credential.rotate',current_setting('opsentis.rotation.account')::uuid,gen_random_uuid());
END $$;
COMMIT;
