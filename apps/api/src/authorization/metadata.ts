import { SetMetadata } from "@nestjs/common";
import type { Permission } from "./policy.js";
export const PublicRoute = () => SetMetadata("opsentis:route", "public");
export const ProtectedRoute = (permission: Permission) =>
  SetMetadata("opsentis:route", permission);
