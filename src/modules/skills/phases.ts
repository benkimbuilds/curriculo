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
