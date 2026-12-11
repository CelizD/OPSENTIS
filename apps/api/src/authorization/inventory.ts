import { BadRequestException, ConflictException } from "@nestjs/common";
import { withTenantTransaction } from "@opsentis/db";
import { synchronize } from "./sync.js";
import { mutateOnboarding } from "./onboarding.js";
import { findVolantiusTemplate } from "@opsentis/contracts";
import { uuid } from "./policy.js";

type Client = Parameters<Parameters<typeof withTenantTransaction>[2]>[0];

export async function mutateInventory(c: Client, tenant: string, raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new BadRequestException();
  const b = raw as Record<string, unknown>;
  if (b.kind === "template") {
    const template = findVolantiusTemplate(b.templateKey);
    if (
      b.action !== "import" ||
      !template ||
      Object.keys(b).some(
        (key) => !["kind", "action", "templateKey"].includes(key),
      )
    )
      throw new BadRequestException();
    // A deliberate owner action creates only a catalog project, not an integration.
    // Existing projects are never overwritten or adopted by template import.
    return mutateInventory(c, tenant, {
      kind: "project",
      action: "create",
      slug: template.key,
      name: template.name,
      ownerId: null,
      labels: ["volantius-template", "unverified"],
    });
  }
  if (b.kind === "sync") return synchronize(c, tenant, b);
  if (b.kind === "integration") return mutateOnboarding(c, tenant, b);
  const {
    kind,
    action,
    id,
    version,
    slug,
    name,
    ownerId,
    labels,
    projectId,
    environmentId,
    sourceId,
    targetId,
  } = b;
  if (
    typeof kind !== "string" ||
    typeof action !== "string" ||
    !["project", "environment", "service", "dependency"].includes(
      String(kind),
    ) ||
    !["create", "update", "archive"].includes(String(action))
  )
    throw new BadRequestException();

  const rejectExtra = (keys: string[]) => {
    if (
      Object.keys(b).some((key) => !["kind", "action", ...keys].includes(key))
    )
      throw new BadRequestException();
  };
  // Serialize lifecycle and graph mutations within one organization.
  await c.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1::text, 17))",
    [tenant],
  );
  try {
    if (kind === "dependency") {
      rejectExtra(["projectId", "sourceId", "targetId"]);
      if (
        !uuid(projectId) ||
        !uuid(sourceId) ||
        !uuid(targetId) ||
        sourceId === targetId ||
        action === "update"
      )
        throw new BadRequestException();
      const params = [tenant, projectId, sourceId, targetId];
      const result =
        action === "create"
          ? await c.query(
              "INSERT INTO opsentis.service_dependencies(tenant_id,project_id,source_id,target_id) SELECT $1,$2,$3,$4 WHERE (SELECT count(*) FROM opsentis.services s JOIN opsentis.environments e ON e.tenant_id=s.tenant_id AND e.id=s.environment_id JOIN opsentis.projects p ON p.tenant_id=s.tenant_id AND p.id=s.project_id WHERE s.tenant_id=$1 AND s.project_id=$2 AND s.id IN ($3,$4) AND s.archived_at IS NULL AND e.archived_at IS NULL AND p.archived_at IS NULL)=2 RETURNING source_id AS id",
              params,
            )
          : await c.query(
              "DELETE FROM opsentis.service_dependencies WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 AND target_id=$4 RETURNING source_id AS id",
              params,
            );
      if (!result.rowCount) throw new ConflictException();
      return { id: result.rows[0].id };
    }
    if (action === "archive") {
      rejectExtra(["id", "version"]);
    } else {
      rejectExtra(
        action === "create"
          ? [
              "slug",
              ...(kind === "environment" ? [] : ["name"]),
              "ownerId",
              "labels",
              ...(kind === "project" ? [] : ["projectId"]),
              ...(kind === "service" ? ["environmentId"] : []),
            ]
          : [
              "id",
              "version",
              ...(kind === "environment" ? [] : ["name"]),
              "ownerId",
              "labels",
            ],
      );
      if (
        kind !== "environment" &&
        (typeof name !== "string" || !name.trim() || name.length > 200)
      )
        throw new BadRequestException();
      if (ownerId !== null && !uuid(ownerId)) throw new BadRequestException();
      if (
        !Array.isArray(labels) ||
        labels.length > 20 ||
        labels.some(
          (label) =>
            typeof label !== "string" ||
            !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(label),
        ) ||
        new Set(labels).size !== labels.length
      )
        throw new BadRequestException();
    }
    if (action === "create") {
      if (
        typeof slug !== "string" ||
        slug.length > 80 ||
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
        (kind !== "project" && !uuid(projectId)) ||
        (kind === "service" && !uuid(environmentId))
      )
        throw new BadRequestException();
    } else if (
      !uuid(id) ||
      !Number.isSafeInteger(version) ||
      Number(version) < 1 ||
      Number(version) > 2147483646
    ) {
      throw new BadRequestException();
    }
    let result;
    if (kind === "project") {
      if (action === "create")
        result = await c.query(
          "INSERT INTO opsentis.projects(tenant_id,slug,name,owner_id,labels) VALUES($1,$2,$3,$4,$5) RETURNING id,version",
          [tenant, slug, (name as string).trim(), ownerId, labels],
        );
      else if (action === "archive")
        result = await c.query(
          "UPDATE opsentis.projects SET archived_at=now(), updated_at=now(), version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL RETURNING id,version",
          [tenant, id, version],
        );
      else
        result = await c.query(
          "UPDATE opsentis.projects SET owner_id=$4, labels=$5, name=$6,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL RETURNING id,version",
          [tenant, id, version, ownerId, labels, (name as string).trim()],
        );
    }
    if (kind === "environment") {
      if (action === "create")
        result = await c.query(
          "INSERT INTO opsentis.environments(tenant_id,project_id,slug,owner_id,labels) SELECT $1,$2,$3,$4,$5 WHERE EXISTS(SELECT 1 FROM opsentis.projects WHERE tenant_id=$1 AND id=$2 AND archived_at IS NULL) RETURNING id,version",
          [tenant, projectId, slug, ownerId, labels],
        );
      else if (action === "archive")
        result = await c.query(
          "UPDATE opsentis.environments SET archived_at=now(), updated_at=now(), version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL RETURNING id,version",
          [tenant, id, version],
        );
      else
        result = await c.query(
          "UPDATE opsentis.environments e SET owner_id=$4, labels=$5,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL AND EXISTS(SELECT 1 FROM opsentis.projects p WHERE p.tenant_id=e.tenant_id AND p.id=e.project_id AND p.archived_at IS NULL) RETURNING id,version",
          [tenant, id, version, ownerId, labels],
        );
    }
    if (kind === "service") {
      if (action === "create")
        result = await c.query(
          "INSERT INTO opsentis.services(tenant_id,project_id,environment_id,slug,name,owner_id,labels) SELECT $1,$2,$3,$4,$5,$6,$7 WHERE EXISTS(SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=$1 AND e.project_id=$2 AND e.id=$3 AND e.archived_at IS NULL AND p.archived_at IS NULL) RETURNING id,version",
          [
            tenant,
            projectId,
            environmentId,
            slug,
            (name as string).trim(),
            ownerId,
            labels,
          ],
        );
      else if (action === "archive")
        result = await c.query(
          "UPDATE opsentis.services SET archived_at=now(), updated_at=now(), version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL RETURNING id,version",
          [tenant, id, version],
        );
      else
        result = await c.query(
          "UPDATE opsentis.services s SET owner_id=$4, labels=$5, name=$6,updated_at=now(),version=version+1 WHERE tenant_id=$1 AND id=$2 AND version=$3 AND archived_at IS NULL AND EXISTS(SELECT 1 FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=s.tenant_id AND e.id=s.environment_id AND e.archived_at IS NULL AND p.archived_at IS NULL) RETURNING id,version",
          [tenant, id, version, ownerId, labels, (name as string).trim()],
        );
    }
    if (!result?.rowCount) throw new ConflictException();
    return { id: result.rows[0].id, version: result.rows[0].version };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") throw new ConflictException();
    if (code === "23503" || code === "23514") throw new BadRequestException();
    throw error;
  }
}
