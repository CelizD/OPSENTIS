import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  BadRequestException,
  ConflictException,
  Injectable,
  OnApplicationShutdown,
  Param,
  Req,
  Header,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { createHash, randomUUID } from "node:crypto";
import { createPool, withTenantTransaction } from "@opsentis/db";
import { dependencyUrl, log } from "@opsentis/config";
import { AuthStore } from "../auth/controller.js";
import {
  allows,
  serviceAllows,
  uuid,
  permissions,
  type Permission,
} from "./policy.js";

import { ProtectedRoute } from "./metadata.js";
import { mutateInventory } from "./inventory.js";
type AuthRequest = {
  headers: { cookie?: string; authorization?: string; origin?: string };
  params?: { tenant: string; project: string };
  authorizedProject?: unknown;
  query: Record<string, unknown>;
};
@Injectable()
export class AuthorizationService implements OnApplicationShutdown {
  private readonly pool = createPool(
    dependencyUrl(process.env, "DATABASE_URL"),
  );
  constructor(private readonly auth: AuthStore) {}
  async onApplicationShutdown() {
    await this.pool.end();
  }
  async project(
    req: AuthRequest,
    tenant: string,
    project: string,
    permission: Permission,
    update?: { name: string; version: number },
  ) {
    if (!uuid(tenant) || !uuid(project)) throw new NotFoundException();
    tenant = tenant.toLowerCase();
    project = project.toLowerCase();
    const bearer = req.headers.authorization;
    if (
      update &&
      bearer === undefined &&
      (!this.auth.config ||
        req.headers.origin !== new URL(this.auth.config.redirectUri).origin)
    )
      throw new ForbiddenException();
    let digest: string | undefined;
    let identity: Awaited<ReturnType<AuthStore["identity"]>> | undefined;
    if (bearer !== undefined) {
      if (req.headers.cookie || !/^Bearer [A-Za-z0-9_-]{43}$/.test(bearer))
        throw new UnauthorizedException();
      digest = createHash("sha256").update(bearer.slice(7)).digest("hex");
    } else {
      try {
        identity = await this.auth.identity(req);
      } catch {
        throw new UnauthorizedException();
      }
    }
    try {
      const operation = await withTenantTransaction(
        this.pool,
        tenant,
        async (c) => {
          let permitted = false;
          let memberId: string | null = null;
          let serviceId: string | null = null;
          if (digest) {
            const account = await c.query<{ id: string; project_id: string }>(
              "SELECT id,project_id FROM opsentis.service_accounts WHERE tenant_id=$1 AND token_digest=$2 AND revoked_at IS NULL AND expires_at>now()",
              [tenant, digest],
            );
            if (!account.rows[0]) throw new UnauthorizedException();
            serviceId = account.rows[0].id;
            const scopes = await c.query<{ scope: string }>(
              "SELECT scope FROM opsentis.service_scopes WHERE tenant_id=$1 AND account_id=$2",
              [tenant, account.rows[0].id],
            );
            permitted = serviceAllows(
              scopes.rows.map((s) => s.scope),
              permission,
              account.rows[0].project_id,
              project,
            );
          } else {
            const rows = await c.query<{
              role: string;
              member_id: string;
              project_id: string | null;
            }>(
              "SELECT m.id AS member_id,r.role,r.project_id FROM opsentis.memberships m JOIN opsentis.role_assignments r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=$1 AND m.issuer=$2 AND m.subject=$3",
              [tenant, identity!.issuer, identity!.subject],
            );
            memberId = rows.rows[0]?.member_id ?? null;
            permitted = allows(rows.rows, permission, project);
            if (
              !permitted &&
              permission === "catalog:write" &&
              identity!.authTime !== undefined &&
              identity!.authTime >= Math.floor(Date.now() / 1000) - 300
            ) {
              const eligible = await c.query(
                "SELECT 1 FROM opsentis.emergency_requests r JOIN opsentis.memberships m ON m.tenant_id=r.tenant_id AND m.id=r.requester_id WHERE r.tenant_id=$1 AND r.project_id=$2 AND m.issuer=$3 AND m.subject=$4 AND r.revoked_at IS NULL AND r.expires_at>now() AND (SELECT count(DISTINCT a.approver_id) FROM opsentis.emergency_approvals a JOIN opsentis.role_assignments ra ON ra.tenant_id=a.tenant_id AND ra.membership_id=a.approver_id AND ra.role='owner' AND ra.project_id IS NULL WHERE a.tenant_id=r.tenant_id AND a.request_id=r.id AND a.approver_id<>r.requester_id)>=2",
                [tenant, project, identity!.issuer, identity!.subject],
              );
              permitted = !!eligible.rowCount;
            }
          }
          const record = async (action: string, result: string) => {
            if (!memberId && !serviceId) return;
            await c.query(
              "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,service_account_id,action,resource_id,correlation_id,event_result) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
              [
                tenant,
                memberId ? "member" : "service",
                memberId,
                serviceId,
                action,
                project,
                randomUUID(),
                result,
              ],
            );
          };
          if (!permitted) {
            await record("authorization.denied", "denied");
            return { denied: true as const };
          }
          if (update) {
            const changed = await c.query(
              "UPDATE opsentis.projects SET name=$3,version=version+1,updated_at=now() WHERE tenant_id=$1 AND id=$2 AND archived_at IS NULL AND version=$4 RETURNING id,slug,name,version",
              [tenant, project, update.name, update.version],
            );
            if (!changed.rows[0]) throw new ConflictException();
            await record("project.updated", "success");
            return { data: changed.rows[0] };
          }
          const result = await c.query(
            "SELECT id,slug,name,version FROM opsentis.projects WHERE tenant_id=$1 AND id=$2 AND archived_at IS NULL",
            [tenant, project],
          );
          if (!result.rows[0]) throw new NotFoundException();
          if (permission === "catalog:read")
            await record("project.read", "success");
          return { data: result.rows[0] };
        },
      );
      if ("denied" in operation) throw new ForbiddenException();
      return operation.data;
    } catch (e) {
      if (
        e instanceof ForbiddenException ||
        e instanceof NotFoundException ||
        e instanceof UnauthorizedException ||
        e instanceof ConflictException
      )
        throw e;
      throw new ServiceUnavailableException();
    }
  }
  async inventory(req: AuthRequest, tenant: string, command?: unknown) {
    if (!uuid(tenant)) throw new NotFoundException();
    tenant = tenant.toLowerCase();
    if (req.headers.authorization) throw new ForbiddenException();
    const page = req.query.page ?? "1";
    if (
      Object.keys(req.query).some((key) => key !== "page") ||
      typeof page !== "string" ||
      !/^[1-9][0-9]{0,3}$/.test(page)
    )
      throw new BadRequestException();
    const offset = (Number(page) - 1) * 100;
    if (
      command !== undefined &&
      (!this.auth.config ||
        req.headers.origin !== new URL(this.auth.config.redirectUri).origin)
    )
      throw new ForbiddenException();
    let identity;
    try {
      identity = await this.auth.identity(req);
    } catch {
      throw new UnauthorizedException();
    }
    return withTenantTransaction(this.pool, tenant, async (c) => {
      const roles = await c.query<{
        role: string;
        project_id: string | null;
        member_id: string;
      }>(
        "SELECT m.id AS member_id,r.role,r.project_id FROM opsentis.memberships m JOIN opsentis.role_assignments r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=$1 AND m.issuer=$2 AND m.subject=$3",
        [tenant, identity.issuer, identity.subject],
      );
      if (!allows(roles.rows, "catalog:inventory", null))
        throw new ForbiddenException();
      if (command !== undefined) {
        const result = await mutateInventory(c, tenant, command);
        const payload = command as { kind?: string; action?: string };
        const action =
          payload.kind === "integration"
            ? "integration." + payload.action
            : payload.kind === "template"
              ? "catalog.template_imported"
              : payload.kind === "sync"
                ? "integration.sync_page"
                : "catalog.changed";
        await c.query(
          "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,action,resource_id,correlation_id) VALUES($1,'member',$2,$3,$4,$5)",
          [tenant, roles.rows[0]!.member_id, action, result.id, randomUUID()],
        );
        return result;
      }
      const projects = await c.query(
        "SELECT id,slug,name,owner_id,labels,version FROM opsentis.projects WHERE tenant_id=$1 AND archived_at IS NULL ORDER BY id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const environments = await c.query(
        "SELECT e.id,e.project_id,e.slug,e.owner_id,e.labels,e.version FROM opsentis.environments e JOIN opsentis.projects p ON p.tenant_id=e.tenant_id AND p.id=e.project_id WHERE e.tenant_id=$1 AND e.archived_at IS NULL AND p.archived_at IS NULL ORDER BY e.id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const services = await c.query(
        "SELECT s.id,s.project_id,s.environment_id,s.slug,s.name,s.owner_id,s.labels,s.version FROM opsentis.services s JOIN opsentis.environments e ON e.tenant_id=s.tenant_id AND e.id=s.environment_id JOIN opsentis.projects p ON p.tenant_id=s.tenant_id AND p.id=s.project_id WHERE s.tenant_id=$1 AND s.archived_at IS NULL AND e.archived_at IS NULL AND p.archived_at IS NULL ORDER BY s.id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const dependencies = await c.query(
        "SELECT project_id,source_id,target_id FROM opsentis.service_dependencies WHERE tenant_id=$1 AND source_id IN (SELECT s.id FROM opsentis.services s JOIN opsentis.environments e ON e.tenant_id=s.tenant_id AND e.id=s.environment_id JOIN opsentis.projects p ON p.tenant_id=s.tenant_id AND p.id=s.project_id WHERE s.tenant_id=$1 AND s.archived_at IS NULL AND e.archived_at IS NULL AND p.archived_at IS NULL) AND target_id IN (SELECT s.id FROM opsentis.services s JOIN opsentis.environments e ON e.tenant_id=s.tenant_id AND e.id=s.environment_id JOIN opsentis.projects p ON p.tenant_id=s.tenant_id AND p.id=s.project_id WHERE s.tenant_id=$1 AND s.archived_at IS NULL AND e.archived_at IS NULL AND p.archived_at IS NULL) ORDER BY source_id,target_id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const onboarding = await c.query(
        "SELECT id,project_id,environment_id,adapter,state,health,failure_code,version,auto_sync FROM opsentis.integration_onboarding WHERE tenant_id=$1 ORDER BY id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const sync = await c.query(
        "SELECT i.id,i.version,COALESCE(s.revision,0) AS revision,s.cursor,s.last_success,s.failure_code,(SELECT count(*)::int FROM opsentis.integration_snapshots r WHERE r.tenant_id=i.tenant_id AND r.mapping_id=i.id AND r.mapping_version=i.version AND r.generation=s.completed_generation) AS resources FROM opsentis.integration_onboarding i LEFT JOIN opsentis.integration_sync s ON s.tenant_id=i.tenant_id AND s.mapping_id=i.id AND s.mapping_version=i.version JOIN opsentis.environments e ON e.tenant_id=i.tenant_id AND e.id=i.environment_id JOIN opsentis.projects p ON p.tenant_id=i.tenant_id AND p.id=i.project_id WHERE i.tenant_id=$1 AND i.state='tested' AND e.archived_at IS NULL AND p.archived_at IS NULL ORDER BY i.id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      const githubPilot = await c.query(
        "SELECT id,project_id,environment_id,repository_id,observed_at,revision,simulated FROM opsentis.github_pilot_bindings WHERE tenant_id=$1 ORDER BY id LIMIT 100 OFFSET $2",
        [tenant, offset],
      );
      return {
        githubPilot: githubPilot.rows,
        sync: sync.rows,
        onboarding: onboarding.rows,
        projects: projects.rows,
        environments: environments.rows,
        services: services.rows,
        dependencies: dependencies.rows,
        limit: 100,
        page: Number(page),
      };
    });
  }
  async exportAudit(req: AuthRequest, tenant: string) {
    if (!uuid(tenant)) throw new NotFoundException();
    if (req.headers.authorization) throw new ForbiddenException();
    const raw = req.query.limit ?? "100";
    if (
      typeof raw !== "string" ||
      !/^\d{1,3}$/.test(raw) ||
      Number(raw) < 1 ||
      Number(raw) > 100 ||
      Object.keys(req.query).some((k) => !["limit", "before"].includes(k))
    )
      throw new BadRequestException();
    let before: string | null = null,
      beforeId: string | null = null;
    if (req.query.before !== undefined) {
      const token = req.query.before;
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(token))
        throw new BadRequestException();
      const parts = Buffer.from(token, "base64url").toString("utf8").split("|");
      if (
        parts.length !== 2 ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(parts[0]!) ||
        !Number.isFinite(Date.parse(parts[0]!)) ||
        !uuid(parts[1])
      )
        throw new BadRequestException();
      before = parts[0]!;
      beforeId = parts[1]!;
    }
    let identity;
    try {
      identity = await this.auth.identity(req);
    } catch {
      throw new UnauthorizedException();
    }
    return withTenantTransaction(this.pool, tenant, async (c) => {
      const roles = await c.query<{
        role: string;
        project_id: string | null;
        member_id: string;
      }>(
        "SELECT m.id AS member_id,r.role,r.project_id FROM opsentis.memberships m JOIN opsentis.role_assignments r ON r.tenant_id=m.tenant_id AND r.membership_id=m.id WHERE m.tenant_id=$1 AND m.issuer=$2 AND m.subject=$3",
        [tenant, identity.issuer, identity.subject],
      );
      if (!allows(roles.rows, "audit:read", null))
        throw new ForbiddenException();
      await c.query(
        "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,action,resource_id,correlation_id) VALUES($1,'member',$2,'audit.export',$1,$3)",
        [tenant, roles.rows[0]!.member_id, randomUUID()],
      );
      const records = await c.query(
        "SELECT id,occurred_at,to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS cursor_time,actor_kind,membership_id,service_account_id,action,resource_id,correlation_id,event_result,integrity_digest=opsentis.audit_digest(to_jsonb(audit_events)) AS integrity_ok FROM opsentis.audit_events WHERE tenant_id=$1 AND ($3::timestamptz IS NULL OR (occurred_at,id)<($3::timestamptz,$4::uuid)) ORDER BY occurred_at DESC,id DESC LIMIT $2",
        [tenant, Number(raw) + 1, before, beforeId],
      );
      if (records.rows.some((r) => !r.integrity_ok))
        throw new ServiceUnavailableException("Audit integrity failed");
      const page = records.rows.slice(0, Number(raw));
      const last = page.at(-1);
      const truncated = records.rows.length > Number(raw);
      return {
        events: page.map(({ cursor_time, ...event }) => {
          void cursor_time;
          return event;
        }),
        truncated,
        nextCursor:
          truncated && last
            ? Buffer.from(last.cursor_time + "|" + last.id).toString(
                "base64url",
              )
            : null,
      };
    });
  }
  async approve(
    req: AuthRequest,
    tenant: string,
    project: string,
    requestId: string,
  ) {
    if (!uuid(tenant) || !uuid(project) || !uuid(requestId))
      throw new NotFoundException();
    if (
      req.headers.authorization ||
      !this.auth.config ||
      req.headers.origin !== new URL(this.auth.config.redirectUri).origin
    )
      throw new ForbiddenException();
    let identity;
    try {
      identity = await this.auth.identity(req);
    } catch {
      throw new UnauthorizedException();
    }
    if (
      identity.authTime === undefined ||
      identity.authTime < Math.floor(Date.now() / 1000) - 300
    )
      throw new ForbiddenException();
    return withTenantTransaction(this.pool, tenant, async (c) => {
      const result = await c.query(
        "INSERT INTO opsentis.emergency_approvals(tenant_id,request_id,approver_id) SELECT r.tenant_id,r.id,m.id FROM opsentis.emergency_requests r JOIN opsentis.memberships m ON m.tenant_id=r.tenant_id JOIN opsentis.role_assignments ra ON ra.tenant_id=m.tenant_id AND ra.membership_id=m.id AND ra.role='owner' AND ra.project_id IS NULL WHERE r.tenant_id=$1 AND r.project_id=$2 AND r.id=$3 AND r.requester_id<>m.id AND r.revoked_at IS NULL AND r.expires_at>now() AND m.issuer=$4 AND m.subject=$5 ON CONFLICT DO NOTHING RETURNING request_id,approver_id",
        [tenant, project, requestId, identity.issuer, identity.subject],
      );
      if (!result.rowCount) throw new ForbiddenException();
      await c.query(
        "INSERT INTO opsentis.audit_events(tenant_id,actor_kind,membership_id,action,resource_id,correlation_id) VALUES($1,'member',$2,'emergency.approved',$3,$4)",
        [tenant, result.rows[0].approver_id, requestId, randomUUID()],
      );
      return { approved: true };
    });
  }
}
@Injectable()
export class RouteGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: AuthorizationService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const kind = this.reflector.get<string>("opsentis:route", ctx.getHandler());
    if (kind === "public") return true;
    if (!permissions.includes(kind as Permission)) return false;
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    if (!req.params) return false;
    try {
      if (kind === "catalog:inventory") {
        req.authorizedProject = await this.authorization.inventory(
          req,
          req.params.tenant,
        );
        return true;
      }
      if (kind === "audit:read") {
        req.authorizedProject = await this.authorization.exportAudit(
          req,
          req.params.tenant,
        );
        return true;
      }
      req.authorizedProject = await this.authorization.project(
        req,
        req.params.tenant,
        req.params.project,
        kind as Permission,
      );
      return true;
    } catch (error) {
      log("authorization_rejected", "api");
      throw error;
    }
  }
}
@Controller("api/v1/organizations/:tenant/projects")
export class ProjectAuthorizationController {
  constructor(private readonly authorization: AuthorizationService) {}
  @Get(":project")
  @ProtectedRoute("catalog:read")
  @Header("Cache-Control", "no-store")
  async get(@Req() req: AuthRequest) {
    return req.authorizedProject;
  }
  @Post(":project/emergency/:request/approve")
  @ProtectedRoute("org:admin")
  @Header("Cache-Control", "no-store")
  async approve(
    @Req() req: AuthRequest,
    @Param("tenant") tenant: string,
    @Param("project") project: string,
    @Param("request") request: string,
  ) {
    return this.authorization.approve(req, tenant, project, request);
  }
  @Patch(":project")
  @ProtectedRoute("catalog:write")
  @Header("Cache-Control", "no-store")
  async rename(
    @Req() req: AuthRequest,
    @Param("tenant") tenant: string,
    @Param("project") project: string,
    @Body() body: unknown,
  ) {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new BadRequestException();
    const value = body as Record<string, unknown>;
    if (
      Object.keys(value).some((k) => !["name", "version"].includes(k)) ||
      typeof value.name !== "string" ||
      !value.name.trim() ||
      value.name.length > 200 ||
      !Number.isSafeInteger(value.version) ||
      Number(value.version) < 1
    )
      throw new BadRequestException();
    return this.authorization.project(req, tenant, project, "catalog:write", {
      name: value.name.trim(),
      version: Number(value.version),
    });
  }
}

@Controller("api/v1/organizations/:tenant/audit")
export class AuditController {
  @Get("export")
  @ProtectedRoute("audit:read")
  @Header("Cache-Control", "no-store")
  @Header("Content-Disposition", 'attachment; filename="audit.json"')
  export(@Req() req: AuthRequest) {
    return req.authorizedProject;
  }
}

@Controller("api/v1/organizations/:tenant/cmdb")
export class InventoryController {
  constructor(private readonly authorization: AuthorizationService) {}
  @Get()
  @ProtectedRoute("catalog:inventory")
  @Header("Cache-Control", "no-store")
  inventory(@Req() req: AuthRequest) {
    return req.authorizedProject;
  }
  @Post()
  @ProtectedRoute("catalog:inventory")
  @Header("Cache-Control", "no-store")
  mutate(
    @Req() req: AuthRequest,
    @Param("tenant") tenant: string,
    @Body() body: unknown,
  ) {
    if (body === undefined) throw new BadRequestException();
    return this.authorization.inventory(req, tenant, body);
  }
}
