export const permissions = [
  "org:admin",
  "catalog:read",
  "catalog:inventory",
  "catalog:write",
  "integration:manage",
  "monitor:read",
  "monitor:write",
  "telemetry:read",
  "devops:read",
  "incident:read",
  "incident:write",
  "incident:respond",
  "audit:read",
] as const;
export type Permission = (typeof permissions)[number];
// No implicit inheritance. Customer/wallboard/support/finance are denied until their resource-level policies exist.
const matrix: Readonly<Record<string, readonly Permission[]>> = {
  owner: [
    "org:admin",
    "catalog:read",
    "catalog:write",
    "catalog:inventory",
    "integration:manage",
  ],
  noc: [
    "catalog:read",
    "monitor:read",
    "monitor:write",
    "telemetry:read",
    "incident:read",
    "incident:write",
    "incident:respond",
  ],
  soc: ["catalog:read"],
  devops: ["catalog:read", "devops:read"],
  agent: [],
  supervisor: [],
  finance: [],
  customer: [],
  wallboard: [],
  auditor: ["audit:read"],
};
export function allows(
  roles: readonly { role: string; project_id: string | null }[],
  permission: Permission,
  project: string | null,
): boolean {
  return roles.some(
    (r) =>
      (r.project_id === null || r.project_id === project) &&
      (project !== null || r.project_id === null) &&
      Object.hasOwn(matrix, r.role) &&
      matrix[r.role]!.includes(permission),
  );
}
export function serviceAllows(
  scopes: readonly string[],
  permission: Permission,
  assignedProject: string,
  project: string | null,
): boolean {
  return (
    project !== null &&
    assignedProject === project &&
    [
      "catalog:read",
      "monitor:read",
      "monitor:write",
      "telemetry:read",
      "devops:read",
    ].includes(permission) &&
    scopes.includes(permission)
  );
}
export const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
