export const permissions = [
  "curriculum:read",
  "curriculum:audit",
  "curriculum:edit",
  "curriculum:publish",
  "submission:create",
  "submission:read-own",
  "submission:evaluate",
  "peer-feedback:create",
  "gallery:read",
  "cohort:read-own",
  "cohort:manage",
  "roster:read",
  "intervention:manage",
  "mentoring:manage",
  "moderation:manage",
  "attendance:manage",
  "role:manage",
  "system:diagnose",
  "partner:configure",
  "partner:review",
  "event:propose",
  "event:manage",
] as const;

export type Permission = (typeof permissions)[number];
export type PlatformRole =
  | "student"
  | "instructor"
  | "staff"
  | "administrator"
  | "curriculum_editor"
  | "developer_administrator"
  | "partner_developer";

const rolePermissions: Record<PlatformRole, ReadonlySet<Permission>> = {
  student: new Set([
    "curriculum:read",
    "submission:create",
    "submission:read-own",
    "peer-feedback:create",
    "gallery:read",
    "cohort:read-own",
    "event:propose",
  ]),
  instructor: new Set([
    "curriculum:read",
    "submission:evaluate",
    "gallery:read",
    "cohort:read-own",
    "roster:read",
    "intervention:manage",
    "mentoring:manage",
    "moderation:manage",
    "event:propose",
  ]),
  staff: new Set([
    "attendance:manage",
    "moderation:manage",
    "event:manage",
    "event:propose",
    "gallery:read",
  ]),
  administrator: new Set([
    "curriculum:read",
    "submission:evaluate",
    "gallery:read",
    "cohort:read-own",
    "cohort:manage",
    "roster:read",
    "intervention:manage",
    "mentoring:manage",
    "moderation:manage",
    "attendance:manage",
    "role:manage",
    "partner:configure",
    "partner:review",
    "event:propose",
    "event:manage",
  ]),
  curriculum_editor: new Set([
    "curriculum:read",
    "curriculum:audit",
    "curriculum:edit",
    "curriculum:publish",
  ]),
  developer_administrator: new Set(permissions),
  partner_developer: new Set(["partner:configure"]),
};

export type AuthorizationContext = {
  verified: boolean;
  organizationRoles: readonly PlatformRole[];
  staffedCohortIds?: readonly string[];
  memberCohortIds?: readonly string[];
};

export function hasPermission(
  context: AuthorizationContext,
  permission: Permission,
): boolean {
  if (!context.verified) return false;
  return context.organizationRoles.some((role) => rolePermissions[role].has(permission));
}

export function canLaunchPartners(roles: readonly PlatformRole[]): boolean {
  return roles.includes("student") || roles.includes("instructor");
}

export function canAccessCohort(
  context: AuthorizationContext,
  cohortId: string,
): boolean {
  if (!context.verified) return false;
  if (context.organizationRoles.includes("administrator") || context.organizationRoles.includes("developer_administrator")) {
    return true;
  }
  return (
    context.staffedCohortIds?.includes(cohortId) === true ||
    context.memberCohortIds?.includes(cohortId) === true
  );
}

export function canManageCohort(
  context: AuthorizationContext,
  cohortId: string,
): boolean {
  if (!hasPermission(context, "cohort:manage") && !hasPermission(context, "roster:read")) {
    return false;
  }
  if (context.organizationRoles.includes("administrator") || context.organizationRoles.includes("developer_administrator")) {
    return true;
  }
  return context.staffedCohortIds?.includes(cohortId) === true;
}
