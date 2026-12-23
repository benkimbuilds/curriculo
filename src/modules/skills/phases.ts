import type { PlatformRole } from "@/modules/authorization/policy";

export const diagnosticPhases = ["baseline", "final"] as const;

/** `baseline` is taken at onboarding, `final` once the program is completed. */
export type DiagnosticPhase = (typeof diagnosticPhases)[number];

/**
 * Which diagnostic a learner may take right now. Each phase is taken once:
 * retaking the baseline would overwrite the starting point the final radar
 * is compared against.
 */
export function resolveOpenPhase(state: {
  baselineCompleted: boolean;
  finalCompleted: boolean;
  programCompleted: boolean;
}): DiagnosticPhase | null {
  if (!state.baselineCompleted) return "baseline";
  if (state.programCompleted && !state.finalCompleted) return "final";
  return null;
}

const teamRoles: readonly PlatformRole[] = [
  "instructor",
  "staff",
  "administrator",
  "developer_administrator",
  "curriculum_editor",
];

/**
 * Whether the baseline is part of this account's onboarding. Accounts that
 * are only learning are sent to it before the program; team members who also
 * have learning access may take it at /diagnostico but are never sent there.
 */
export function startsWithDiagnostic(roles: readonly PlatformRole[]): boolean {
  return !roles.some((role) => teamRoles.includes(role));
}
