-- Executed by the sandbox migration administrator, never the runtime API.
CREATE ROLE opsentis_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
CREATE SCHEMA opsentis;
REVOKE ALL ON SCHEMA opsentis FROM PUBLIC;
GRANT USAGE ON SCHEMA opsentis TO opsentis_api;

CREATE TABLE opsentis.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE TABLE opsentis.memberships (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  issuer text NOT NULL CHECK (length(btrim(issuer)) > 0),
  subject text NOT NULL CHECK (length(btrim(subject)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, issuer, subject)
);

CREATE TABLE opsentis.projects (
  tenant_id uuid NOT NULL REFERENCES opsentis.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE opsentis.environments (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, project_id, id),
  UNIQUE (tenant_id, project_id, slug),
  FOREIGN KEY (tenant_id, project_id) REFERENCES opsentis.projects(tenant_id, id)
);

-- Fail closed until authenticated tenant context is implemented in F02.02.
ALTER TABLE opsentis.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.projects FORCE ROW LEVEL SECURITY;
ALTER TABLE opsentis.environments ENABLE ROW LEVEL SECURITY;
ALTER TABLE opsentis.environments FORCE ROW LEVEL SECURITY;
