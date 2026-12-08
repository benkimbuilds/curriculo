import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { loadStudentContext } from "@/app/(app)/programa/student-data";
import { programDiagnostic, UNSURE_OPTION_ID } from "@/modules/skills/program-diagnostic";
import { DiagnosticAnswerError, parseDiagnosticAnswers, toPublicDiagnostic } from "@/modules/skills/scoring";
import { findDiagnostic, getDiagnosticState } from "@/modules/skills/service";
import { skillCategoryLabels, skills } from "@/modules/skills/taxonomy";
import type { DiagnosticAnswers } from "@/modules/skills/types";

import { DiagnosticFlow, type DiagnosticFlowSkill } from "./diagnostic-flow";

export const metadata: Metadata = { title: "Diagnóstico de habilidades" };

/** Answers of an attempt left midway, when they still match the current questions. */
async function loadSavedAnswers(userId: string, phase: "baseline" | "final"): Promise<DiagnosticAnswers> {
  const attempt = await findDiagnostic(userId, phase);
  if (!attempt || attempt.status !== "in_progress" || attempt.diagnosticVersion !== programDiagnostic.version) {
    return {};
  }
  try {
    return parseDiagnosticAnswers(programDiagnostic, attempt.answers);
  } catch (error) {
    if (error instanceof DiagnosticAnswerError) return {};
    throw error;
  }
}

// Rendering never writes: the attempt row is created by the first server action.
export default async function DiagnosticPage() {
  const context = await loadStudentContext("/diagnostico", { skipDiagnosticGate: true });
  const { openPhase } = await getDiagnosticState({
    userId: context.user.id,
    programCompleted: context.enrollment.status === "completed",
  });
  if (!openPhase) redirect("/diagnostico/resultado");

  const questions = toPublicDiagnostic(programDiagnostic);
  const flowSkills: DiagnosticFlowSkill[] = skills.map((skill) => ({
    id: skill.id,
    category: skill.category,
    label: skill.label,
    description: skill.description,
    categoryLabel: skillCategoryLabels[skill.category],
  }));

  return (
    <DiagnosticFlow
      firstName={context.user.name.trim().split(/\s+/)[0] ?? ""}
      initialAnswers={await loadSavedAnswers(context.user.id, openPhase)}
      phase={openPhase}
      questions={questions}
      skills={flowSkills}
      unsureOptionId={UNSURE_OPTION_ID}
    />
  );
}
