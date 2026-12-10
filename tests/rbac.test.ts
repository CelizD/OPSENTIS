import { describe, expect, it } from "vitest";
import { allows, serviceAllows } from "../apps/api/src/authorization/policy.js";
describe("explicit RBAC matrix", () => {
  it("owner grants catalog write but not unrelated monitor or audit permissions", () => {
    const roles = [{ role: "owner", project_id: null }];
    expect(allows(roles, "catalog:write", "p1")).toBe(true);
    expect(allows(roles, "monitor:write", "p1")).toBe(false);
    expect(allows(roles, "audit:read", "p1")).toBe(false);
  });
  it("project grants cannot escape their project or become organization grants", () => {
    const roles = [{ role: "noc", project_id: "p1" }];
    expect(allows(roles, "monitor:write", "p1")).toBe(true);
    expect(allows(roles, "monitor:write", "p2")).toBe(false);
    expect(allows(roles, "monitor:write", null)).toBe(false);
    expect(allows(roles, "catalog:write", "p1")).toBe(false);
  });
  it.each([
    "platform_admin",
    "customer",
    "wallboard",
    "constructor",
    "__proto__",
    "agent",
    "finance",
    "unknown",
  ])("denies unimplemented or unknown role %s", (role) => {
    expect(allows([{ role, project_id: null }], "catalog:read", "p1")).toBe(
      false,
    );
  });
  it("scopes cannot become human or cross-project privileges", () => {
    expect(serviceAllows(["catalog:read"], "catalog:read", "p1", "p1")).toBe(
      true,
    );
    expect(serviceAllows(["catalog:read"], "catalog:read", "p1", "p2")).toBe(
      false,
    );
    expect(serviceAllows(["catalog:read"], "catalog:read", "p1", null)).toBe(
      false,
    );
    expect(serviceAllows(["org:admin"], "org:admin", "p1", "p1")).toBe(false);
    expect(serviceAllows(["catalog:write"], "catalog:write", "p1", "p1")).toBe(
      false,
    );
  });
});
