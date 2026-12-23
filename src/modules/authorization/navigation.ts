import type { PlatformRole } from "./policy";

function isPartnerOnly(roles: readonly PlatformRole[]): boolean {
  return (
    roles.includes("partner_developer") &&
    !roles.includes("student") &&
    !roles.includes("instructor") &&
    !roles.includes("staff") &&
    !roles.includes("administrator") &&
    !roles.includes("developer_administrator") &&
    !roles.includes("curriculum_editor")
  );
}

export function hasLearningAccess(roles: readonly PlatformRole[], hasLearningEnrollment = false): boolean {
  // Partner-only: never unlock student nav/routes from a leftover enrollment.
  if (isPartnerOnly(roles)) return false;
  return hasLearningEnrollment || roles.includes("student");
}

export function getRoleHomeDestination(
  roles: readonly PlatformRole[],
  hasLearningEnrollment = false,
): { href: string; label: string } {
  if (isPartnerOnly(roles)) return { href: "/partner", label: "Integraciones" };
  if (hasLearningAccess(roles, hasLearningEnrollment)) return { href: "/dashboard", label: "Dashboard" };
  if (roles.includes("developer_administrator") || roles.includes("administrator")) {
    return { href: "/staff", label: "Equipo" };
  }
  if (roles.includes("instructor")) return { href: "/staff", label: "Equipo" };
  if (roles.includes("staff")) return { href: "/admin/asistencia", label: "Asistencia" };
  if (roles.includes("curriculum_editor")) return { href: "/admin/curriculo", label: "Currículo" };
  if (roles.includes("partner_developer")) return { href: "/partner", label: "Integraciones" };
  // Sesión activa sin roles aún: el dashboard aprovisiona al estudiante.
  return { href: "/dashboard", label: "Dashboard" };
}
