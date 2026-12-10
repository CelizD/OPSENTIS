CREATE TABLE opsentis.services (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  environment_id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, environment_id, slug),
  FOREIGN KEY (tenant_id, project_id, environment_id)
    REFERENCES opsentis.environments(tenant_id, project_id, id)
);
CREATE INDEX services_project_idx ON opsentis.services(tenant_id, project_id, environment_id);
ALTER TABLE opsentis.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.services FORCE ROW LEVEL SECURITY;
