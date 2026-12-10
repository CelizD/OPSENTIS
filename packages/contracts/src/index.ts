export type Health = { status: "ok" | "unavailable"; mode: "sandbox" };
export type ServiceState =
  | "unknown"
  | "healthy"
  | "degraded"
  | "down"
  | "maintenance";
export const routes = [
  "overview",
  "projects",
  "infrastructure",
  "observability",
  "devops",
  "incidents",
  "support",
  "calls",
  "customers",
  "security",
  "finops",
  "ai",
  "reports",
  "settings",
] as const;
