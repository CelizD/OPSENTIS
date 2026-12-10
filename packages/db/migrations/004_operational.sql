-- Operational persistence only; authenticated endpoints and dispatch arrive later.
CREATE TABLE opsentis.integrations (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider ~ '^[a-z][a-z0-9_-]{0,49}$'),
  external_id text NOT NULL CHECK (length(btrim(external_id)) BETWEEN 1 AND 200),
  secret_ref uuid, -- Opaque reference only; never store credentials here.
  status text NOT NULL DEFAULT 'disabled' CHECK (status IN ('disabled','active','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,provider,external_id),
  CHECK (status <> 'active' OR secret_ref IS NOT NULL)
);
CREATE TABLE opsentis.checks (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text NOT NULL CHECK (kind IN ('http','tcp','heartbeat','synthetic')),
  interval_seconds integer NOT NULL CHECK (interval_seconds BETWEEN 5 AND 86400),
  timeout_ms integer NOT NULL CHECK (timeout_ms BETWEEN 100 AND 120000),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,service_id,slug),
  FOREIGN KEY (tenant_id,service_id) REFERENCES opsentis.services(tenant_id,id),
  CHECK (timeout_ms <= interval_seconds::bigint * 1000)
);
CREATE TABLE opsentis.check_runs (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  check_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('up','down','timeout','error','unknown')),
  latency_ms integer CHECK (latency_ms >= 0),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,check_id) REFERENCES opsentis.checks(tenant_id,id),
  CHECK (finished_at >= occurred_at)
) PARTITION BY HASH (tenant_id);

CREATE TABLE opsentis.incidents (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  service_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  severity text NOT NULL CHECK (severity IN ('info','low','medium','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','mitigated','resolved')),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,service_id) REFERENCES opsentis.services(tenant_id,id),
  CHECK ((status = 'resolved') = (resolved_at IS NOT NULL)),
  CHECK (resolved_at IS NULL OR resolved_at >= created_at)
);
CREATE TABLE opsentis.alerts (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  check_id uuid NOT NULL,
  incident_id uuid,
  fingerprint text NOT NULL CHECK (length(btrim(fingerprint)) BETWEEN 1 AND 200),
  severity text NOT NULL CHECK (severity IN ('info','low','medium','high','critical')),
  status text NOT NULL DEFAULT 'firing' CHECK (status IN ('firing','acknowledged','resolved')),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,check_id) REFERENCES opsentis.checks(tenant_id,id),
  FOREIGN KEY (tenant_id,incident_id) REFERENCES opsentis.incidents(tenant_id,id),
  CHECK (status <> 'acknowledged' OR acknowledged_at IS NOT NULL),
  CHECK ((status = 'resolved') = (resolved_at IS NOT NULL)),
  CHECK (acknowledged_at IS NULL OR acknowledged_at >= created_at),
  CHECK (resolved_at IS NULL OR resolved_at >= created_at),
  CHECK (acknowledged_at IS NULL OR resolved_at IS NULL OR resolved_at >= acknowledged_at)
);
CREATE UNIQUE INDEX alerts_active_fingerprint_uq ON opsentis.alerts(tenant_id,fingerprint)
WHERE status <> 'resolved';

CREATE TABLE opsentis.tickets (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  incident_id uuid,
  service_id uuid,
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 200),
  priority text NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved','closed')),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,incident_id) REFERENCES opsentis.incidents(tenant_id,id),
  FOREIGN KEY (tenant_id,service_id) REFERENCES opsentis.services(tenant_id,id),
  CHECK ((status = 'closed') = (closed_at IS NOT NULL)),
  CHECK (closed_at IS NULL OR closed_at >= created_at)
);
CREATE TABLE opsentis.audit_events (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_kind text NOT NULL CHECK (actor_kind IN ('member','system')),
  membership_id uuid,
  action text NOT NULL CHECK (action ~ '^[a-z][a-z0-9_.-]{0,99}$'),
  resource_id uuid NOT NULL,
  correlation_id uuid NOT NULL,
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,membership_id) REFERENCES opsentis.memberships(tenant_id,id),
  CHECK ((actor_kind = 'member') = (membership_id IS NOT NULL))
) PARTITION BY HASH (tenant_id);

CREATE TABLE opsentis.outbox (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9_.-]{0,99}$'),
  schema_version integer NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  resource_id uuid NOT NULL,
  correlation_id uuid NOT NULL,
  causation_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 16384),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','failed')),
  available_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (tenant_id,id),
  CHECK ((status = 'published') = (published_at IS NOT NULL)),
  CHECK (published_at IS NULL OR published_at >= occurred_at)
);

-- Tenant hash partitions preserve tenant/id uniqueness, including across timestamps.
-- No direct runtime grants on children; parent routing is the only supported access.
DO $$
DECLARE parent text; child text; i integer;
BEGIN
  FOREACH parent IN ARRAY ARRAY['check_runs','audit_events'] LOOP
    FOR i IN 0..3 LOOP
      child := parent || '_p' || i;
      EXECUTE format('CREATE TABLE opsentis.%I PARTITION OF opsentis.%I FOR VALUES WITH (MODULUS 4, REMAINDER %s)', child,parent,i);
      EXECUTE format('ALTER TABLE opsentis.%I ENABLE ROW LEVEL SECURITY',child);
      EXECUTE format('ALTER TABLE opsentis.%I FORCE ROW LEVEL SECURITY',child);
    END LOOP;
  END LOOP;
END $$;
CREATE INDEX integrations_cursor_idx ON opsentis.integrations(tenant_id,created_at DESC,id DESC);
CREATE INDEX checks_cursor_idx ON opsentis.checks(tenant_id,created_at DESC,id DESC);
CREATE INDEX check_runs_cursor_idx ON opsentis.check_runs(tenant_id,check_id,occurred_at DESC,id DESC);
CREATE INDEX check_runs_time_idx ON opsentis.check_runs(tenant_id,occurred_at DESC,id DESC);
CREATE INDEX alerts_cursor_idx ON opsentis.alerts(tenant_id,created_at DESC,id DESC);
CREATE INDEX alerts_check_idx ON opsentis.alerts(tenant_id,check_id,created_at DESC,id DESC);
CREATE INDEX alerts_incident_idx ON opsentis.alerts(tenant_id,incident_id);
CREATE INDEX incidents_cursor_idx ON opsentis.incidents(tenant_id,created_at DESC,id DESC);
CREATE INDEX incidents_service_idx ON opsentis.incidents(tenant_id,service_id);
CREATE INDEX tickets_cursor_idx ON opsentis.tickets(tenant_id,created_at DESC,id DESC);
CREATE INDEX tickets_incident_idx ON opsentis.tickets(tenant_id,incident_id);
CREATE INDEX tickets_service_idx ON opsentis.tickets(tenant_id,service_id);
CREATE INDEX audit_events_cursor_idx ON opsentis.audit_events(tenant_id,occurred_at DESC,id DESC);
CREATE INDEX audit_events_member_idx ON opsentis.audit_events(tenant_id,membership_id);
CREATE INDEX outbox_cursor_idx ON opsentis.outbox(tenant_id,occurred_at DESC,id DESC);
CREATE INDEX outbox_pending_idx ON opsentis.outbox(tenant_id,available_at,id) WHERE status='pending';

-- Least privilege: no runtime deletes yet; lifecycle is F02.05.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['integrations','checks','check_runs','incidents','alerts','tickets','audit_events','outbox'] LOOP
    EXECUTE format('ALTER TABLE opsentis.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE opsentis.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY tenant_api_read ON opsentis.%I FOR SELECT TO opsentis_api USING (tenant_id=opsentis.current_tenant())',t);
    EXECUTE format('CREATE POLICY tenant_api_insert ON opsentis.%I FOR INSERT TO opsentis_api WITH CHECK (tenant_id=opsentis.current_tenant())',t);
    EXECUTE format('GRANT SELECT, INSERT ON opsentis.%I TO opsentis_api',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['integrations','checks','incidents','alerts','tickets'] LOOP
    EXECUTE format('CREATE POLICY tenant_api_update ON opsentis.%I FOR UPDATE TO opsentis_api USING (tenant_id=opsentis.current_tenant()) WITH CHECK (tenant_id=opsentis.current_tenant())',t);
    EXECUTE format('GRANT UPDATE ON opsentis.%I TO opsentis_api',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['checks','check_runs','alerts','incidents','outbox'] LOOP
    EXECUTE format('CREATE POLICY tenant_worker_read ON opsentis.%I FOR SELECT TO opsentis_worker USING (tenant_id=opsentis.current_tenant())',t);
    EXECUTE format('GRANT SELECT ON opsentis.%I TO opsentis_worker',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['check_runs','alerts','audit_events','outbox'] LOOP
    EXECUTE format('CREATE POLICY tenant_worker_insert ON opsentis.%I FOR INSERT TO opsentis_worker WITH CHECK (tenant_id=opsentis.current_tenant())',t);
    EXECUTE format('GRANT INSERT ON opsentis.%I TO opsentis_worker',t);
  END LOOP;
END $$;
-- Checks are executed by worker; API can inspect but not fabricate measurements.
REVOKE INSERT ON opsentis.check_runs FROM opsentis_api;
DROP POLICY tenant_api_insert ON opsentis.check_runs;
ALTER POLICY tenant_worker_insert ON opsentis.audit_events WITH CHECK (tenant_id=opsentis.current_tenant() AND actor_kind='system');
ALTER POLICY tenant_api_insert ON opsentis.outbox WITH CHECK (tenant_id=opsentis.current_tenant() AND status='pending' AND attempts=0);
ALTER POLICY tenant_worker_insert ON opsentis.outbox WITH CHECK (tenant_id=opsentis.current_tenant() AND status='pending' AND attempts=0);
