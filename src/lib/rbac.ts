export const roles = [
  "ADMIN",
  "MANAGER",
] as const;

export type Role = (typeof roles)[number];

export type Permission =
  | "app.view"
  | "users.manage"
  | "audit.read"
  | "employees.read"
  | "employees.manage"
  | "org.manage"
  | "eval.periods.manage"
  | "eval.templates.manage"
  | "eval.assignments.manage"
  | "eval.write"
  | "eval.review"
  | "eval.approve"
  | "reports.view"
  | "analytics.view";

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: [
    "app.view",
    "users.manage",
    "audit.read",
    "employees.read",
    "employees.manage",
    "org.manage",
    "eval.periods.manage",
    "eval.templates.manage",
    "eval.assignments.manage",
    "eval.write",
    "eval.review",
    "eval.approve",
    "reports.view",
    "analytics.view",
  ],
  MANAGER: [
    "app.view",
    "employees.read",
    "employees.manage",
    "org.manage",
    "eval.templates.manage",
    "eval.assignments.manage",
    "eval.write",
    "eval.review",
    "reports.view",
    "analytics.view",
  ],
};

export function permissionsForRole(role: Role | null | undefined) {
  if (!role) return [];
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(
  permissions: Iterable<Permission>,
  required: Permission | Permission[],
) {
  const set = new Set(permissions);
  const requiredList = Array.isArray(required) ? required : [required];
  return requiredList.every((p) => set.has(p));
}
