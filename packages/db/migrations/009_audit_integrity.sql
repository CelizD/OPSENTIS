-- Retain the existing partitioned audit table; extend typed metadata only.
ALTER TABLE opsentis.audit_events DROP CONSTRAINT audit_events_actor_kind_check;
ALTER TABLE opsentis.audit_events ADD CONSTRAINT audit_events_actor_kind_check CHECK (actor_kind IN ('member','system','service'));
ALTER TABLE opsentis.audit_events ADD COLUMN service_account_id uuid;
ALTER TABLE opsentis.audit_events ADD COLUMN event_result text NOT NULL DEFAULT 'success' CHECK (event_result IN ('success','denied','failure'));
ALTER TABLE opsentis.audit_events ADD CONSTRAINT audit_service_actor CHECK ((actor_kind='service')=(service_account_id IS NOT NULL));
ALTER TABLE opsentis.audit_events ADD COLUMN integrity_digest text;
CREATE FUNCTION opsentis.audit_digest(e jsonb) RETURNS text
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT encode(sha256(convert_to(((e - 'integrity_digest' - 'occurred_at') || jsonb_build_object('occurred_at',extract(epoch FROM (e->>'occurred_at')::timestamptz)))::text,'UTF8')),'hex')
$$;
-- Migration owner owns the table but FORCE RLS requires an explicit temporary policy.
CREATE POLICY audit_backfill ON opsentis.audit_events FOR ALL TO opsentis_migrator USING (true) WITH CHECK (true);
UPDATE opsentis.audit_events e SET integrity_digest=opsentis.audit_digest(to_jsonb(e));
DROP POLICY audit_backfill ON opsentis.audit_events;
ALTER TABLE opsentis.audit_events ALTER COLUMN integrity_digest SET NOT NULL;
CREATE FUNCTION opsentis.audit_seal() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Audit events are immutable'; END IF;
 NEW.integrity_digest=opsentis.audit_digest(to_jsonb(NEW));
 RETURN NEW;
END $$;
CREATE TRIGGER audit_seal BEFORE INSERT OR UPDATE ON opsentis.audit_events FOR EACH ROW EXECUTE FUNCTION opsentis.audit_seal();
-- The worker policy continues to allow system actors only.
