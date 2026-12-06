"use server";

import { revalidatePath } from "next/cache";

import { requireVerifiedSession } from "@/modules/auth/session";
import { findActiveEnrollment } from "@/modules/enrollment/queries";
import { DiagnosticAnswerError, DiagnosticIncompleteError } from "@/modules/skills/scoring";
import {
  completeDiagnostic,
  DiagnosticClosedError,
  getDiagnosticState,
  saveDiagnosticAnswers,
  startDiagnostic,
} from "@/modules/skills/service";
import { logger } from "@/shared/logger";

export type DiagnosticActionResult =
  | { status: "saved" }
  | { status: "completed" }
  | { status: "error"; message: string };

const signedOut: DiagnosticActionResult = {
  status: "error",
  message: "Tu sesión terminó. Inicia sesión de nuevo para continuar.",
};

/**
 * The phase is decided here from the learner's own records, never taken from
 * the browser, so a request cannot reopen a baseline or start the final early.
 */
async function resolveOpenAttempt() {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return null;
  const enrollment = await findActiveEnrollment(session.user.id);
  const { openPhase } = await getDiagnosticState({
    userId: session.user.id,
    programCompleted: enrollment?.enrollment.status === "completed",
  });
  return { userId: session.user.id, phase: openPhase };
}

/** Saves the answers of the step the learner just left, so they can resume later. */
export async function saveDiagnosticAnswersAction(answers: unknown): Promise<DiagnosticActionResult> {
  const attempt = await resolveOpenAttempt();
  if (!attempt) return signedOut;
  if (!attempt.phase) return { status: "saved" };
  try {
    await startDiagnostic({ userId: attempt.userId, phase: attempt.phase });
    await saveDiagnosticAnswers({ userId: attempt.userId, phase: attempt.phase, answers });
    return { status: "saved" };
  } catch (error) {
    if (!(error instanceof DiagnosticAnswerError) && !(error instanceof DiagnosticClosedError)) {
      logger.error({ err: error, userId: attempt.userId }, "Saving skill diagnostic answers failed");
    }
    return { status: "error", message: "No pudimos guardar tu avance. Tus respuestas se enviarán al terminar." };
  }
}

/**
 * Scores the diagnostic with every answer on screen. Returns instead of
 * redirecting so the questionnaire can tell a failed request from a finished
 * diagnostic and keep the learner's answers on screen.
 */
export async function completeDiagnosticAction(answers: unknown): Promise<DiagnosticActionResult> {
  const attempt = await resolveOpenAttempt();
  if (!attempt) return signedOut;
  if (attempt.phase) {
    try {
      await startDiagnostic({ userId: attempt.userId, phase: attempt.phase });
      await completeDiagnostic({ userId: attempt.userId, phase: attempt.phase, answers });
    } catch (error) {
      if (error instanceof DiagnosticIncompleteError) {
        return { status: "error", message: "Todavía faltan respuestas. Revisa cada área antes de terminar." };
      }
      if (error instanceof DiagnosticAnswerError || error instanceof DiagnosticClosedError) {
        return { status: "error", message: "El diagnóstico cambió mientras respondías. Recarga la página para continuar." };
      }
      logger.error({ err: error, userId: attempt.userId }, "Completing skill diagnostic failed");
      return { status: "error", message: "No pudimos guardar tu diagnóstico. Intenta de nuevo." };
    }
    revalidatePath("/dashboard");
    revalidatePath("/diagnostico");
  }
  return { status: "completed" };
}
