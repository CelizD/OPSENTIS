CREATE TABLE opsentis.idempotency_keys (
  tenant_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  scope text NOT NULL CHECK (scope IN ('ticket.create','ticket.update')),
  key text NOT NULL CHECK (length(key) BETWEEN 1 AND 128),
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  response jsonb CHECK (response IS NULL OR jsonb_typeof(response)='object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,actor_id,scope,key),
  FOREIGN KEY (tenant_id,actor_id) REFERENCES opsentis.memberships(tenant_id,id)
);
ALTER TABLE opsentis.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.idempotency_keys FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON opsentis.idempotency_keys TO opsentis_api;
GRANT UPDATE(response) ON opsentis.idempotency_keys TO opsentis_api;
CREATE POLICY idempotency_api ON opsentis.idempotency_keys FOR ALL TO opsentis_api
USING (tenant_id=opsentis.current_tenant()) WITH CHECK (tenant_id=opsentis.current_tenant());
CREATE INDEX idempotency_created_idx ON opsentis.idempotency_keys(tenant_id,created_at);

ALTER TABLE opsentis.outbox ADD COLUMN lease_token uuid;
ALTER TABLE opsentis.outbox ADD COLUMN lease_until timestamptz;
ALTER TABLE opsentis.outbox ADD CONSTRAINT outbox_lease_pair CHECK (
  (lease_token IS NULL)=(lease_until IS NULL) AND (status='pending' OR lease_token IS NULL)
);
ALTER POLICY tenant_api_insert ON opsentis.outbox WITH CHECK (
  tenant_id=opsentis.current_tenant() AND status='pending' AND attempts=0 AND lease_token IS NULL
);
ALTER POLICY tenant_worker_insert ON opsentis.outbox WITH CHECK (
  tenant_id=opsentis.current_tenant() AND status='pending' AND attempts=0 AND lease_token IS NULL
);
GRANT UPDATE(status,available_at,published_at,attempts,lease_token,lease_until) ON opsentis.outbox TO opsentis_worker;
CREATE POLICY outbox_worker_update ON opsentis.outbox FOR UPDATE TO opsentis_worker
USING (tenant_id=opsentis.current_tenant() AND status='pending')
WITH CHECK (tenant_id=opsentis.current_tenant());

-- Durable idempotent sandbox consumer effect; no external side effects.
CREATE TABLE opsentis.event_receipts (
  tenant_id uuid NOT NULL,
  event_id uuid NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,event_id),
  FOREIGN KEY (tenant_id,event_id) REFERENCES opsentis.outbox(tenant_id,id)
);
ALTER TABLE opsentis.event_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.event_receipts FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON opsentis.event_receipts TO opsentis_worker;
CREATE POLICY receipt_worker ON opsentis.event_receipts FOR ALL TO opsentis_worker
USING (tenant_id=opsentis.current_tenant()) WITH CHECK (tenant_id=opsentis.current_tenant());
