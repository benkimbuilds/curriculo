"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import {
  addMenteeFollowUpNote,
  assignCohortDirectMentor,
  assignDirectMentor,
  endDirectMentorAssignment,
  reassignDirectMentor,
  reviewMenteeSubmission,
  toggleMenteeFollowUpNoteResolution,
} from "./service";

export type MentoringActionState = { status: "idle" | "success" | "error"; message: string };

function revalidateMentoringPaths(studentUserId?: string, cohortId?: string | null) {
  revalidatePath("/staff/mentoria");
  revalidatePath("/dashboard");
  if (studentUserId) {
    revalidatePath(`/staff/mentoria/estudiantes/${studentUserId}`);
    revalidatePath(`/admin/usuarios/${studentUserId}`);
  }
  if (cohortId) {
    revalidatePath(`/staff/cohortes/${cohortId}`);
    if (studentUserId) {
      revalidatePath(`/staff/cohortes/${cohortId}/estudiantes/${studentUserId}`);
    }
  }
}

export async function assignDirectMentorAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const rawMentor = formData.get("mentorUserId");
    const session = await requireCurrentSession();
    const resolvedMentorId = rawMentor === "self" ? session.user.id : rawMentor;
    const input = z
      .object({
        studentUserId: z.uuid(),
        mentorUserId: z.uuid(),
      })
      .parse({
        studentUserId: formData.get("studentUserId"),
        mentorUserId: resolvedMentorId,
      });
    const organizationId = await resolveDefaultOrganizationId();
    await assignDirectMentor(
      organizationId,
      input.studentUserId,
      input.mentorUserId,
      session.user.id,
    );
    revalidateMentoringPaths(input.studentUserId);
    revalidatePath(`/admin/usuarios/${input.mentorUserId}`);
    return {
      status: "success",
      message: rawMentor === "self" ? "Estudiante asignado a tu lista." : "Mentor directo asignado.",
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Selecciona un estudiante y un mentor válidos." };
    }
    if (error instanceof Error && error.message === "SELF_PACED_ENROLLMENT_REQUIRED") {
      return { status: "error", message: "El estudiante no tiene una inscripción autodidacta activa." };
    }
    if (error instanceof Error && error.message === "MENTOR_STUDENT_SAME_USER") {
      return { status: "error", message: "Una persona no puede ser su propio mentor." };
    }
    return { status: "error", message: "No pudimos asignar el mentor. Inténtalo de nuevo." };
  }
}

export async function assignCohortDirectMentorAction(
  cohortId: string,
  formData: FormData,
): Promise<void> {
  const input = z
    .object({ studentUserId: z.uuid(), mentorUserId: z.uuid() })
    .parse(Object.fromEntries(formData));
  const session = await requireCurrentSession();
  await assignCohortDirectMentor(cohortId, input.studentUserId, input.mentorUserId, session.user.id);
  revalidateMentoringPaths(input.studentUserId, cohortId);
}

export async function reassignDirectMentorAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const input = z
      .object({
        assignmentId: z.uuid(),
        mentorUserId: z.uuid(),
      })
      .parse({
        assignmentId: formData.get("assignmentId"),
        mentorUserId: formData.get("mentorUserId"),
      });
    const session = await requireCurrentSession();
    const organizationId = await resolveDefaultOrganizationId();
    const result = await reassignDirectMentor(
      organizationId,
      input.assignmentId,
      input.mentorUserId,
      session.user.id,
    );
    revalidateMentoringPaths(result.studentUserId, result.cohortId);
    revalidatePath(`/admin/usuarios/${input.mentorUserId}`);
    return { status: "success", message: "Mentoría reasignada." };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Selecciona un mentor válido." };
    }
    if (error instanceof Error && error.message === "MENTOR_STUDENT_SAME_USER") {
      return { status: "error", message: "El estudiante no puede ser su propio mentor." };
    }
    if (error instanceof Error && error.message === "MENTOR_ASSIGNMENT_NOT_OWNED") {
      return { status: "error", message: "No tienes permiso para modificar esta asignación." };
    }
    return { status: "error", message: "No pudimos reasignar el mentor. Inténtalo de nuevo." };
  }
}

export async function endDirectMentorAction(formData: FormData): Promise<void> {
  const assignmentId = z.uuid().parse(formData.get("assignmentId"));
  const session = await requireCurrentSession();
  const organizationId = await resolveDefaultOrganizationId();
  const ended = await endDirectMentorAssignment(organizationId, assignmentId, session.user.id);
  revalidateMentoringPaths(ended.studentUserId, ended.cohortId);
}

export async function endDirectMentorWithStateAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const assignmentId = z.uuid().parse(formData.get("assignmentId"));
    const session = await requireCurrentSession();
    const organizationId = await resolveDefaultOrganizationId();
    const ended = await endDirectMentorAssignment(organizationId, assignmentId, session.user.id);
    revalidateMentoringPaths(ended.studentUserId, ended.cohortId);
    return { status: "success", message: "Asignación retirada." };
  } catch (error) {
    if (error instanceof Error && error.message === "MENTOR_ASSIGNMENT_NOT_OWNED") {
      return { status: "error", message: "No tienes permiso para retirar esta asignación." };
    }
    return { status: "error", message: "No pudimos retirar la asignación." };
  }
}

export async function addMenteeNoteAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const parsed = z
      .object({
        studentUserId: z.uuid(),
        category: z.enum([
          "academic_support",
          "attendance_follow_up",
          "technical_support",
          "wellbeing_check_in",
          "accommodation",
          "other",
        ]),
        note: z.string().trim().min(3).max(2_000),
        followUpAt: z
          .string()
          .optional()
          .refine(
            (value) => value === undefined || !Number.isNaN(Date.parse(value)),
            "La fecha de seguimiento no es válida.",
          ),
      })
      .parse({
        studentUserId: formData.get("studentUserId"),
        category: formData.get("category"),
        note: formData.get("note"),
        followUpAt: formData.get("followUpAt") || undefined,
      });

    const session = await requireCurrentSession();
    const organizationId = await resolveDefaultOrganizationId();
    const created = await addMenteeFollowUpNote(session.user.id, organizationId, {
      studentUserId: parsed.studentUserId,
      category: parsed.category,
      note: parsed.note,
      followUpAt: parsed.followUpAt ? new Date(parsed.followUpAt) : null,
    });
    revalidateMentoringPaths(parsed.studentUserId, created.cohortId);
    return { status: "success", message: "Nota de seguimiento guardada." };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Escribe una nota de al menos 3 caracteres y verifica la fecha." };
    }
    return { status: "error", message: "No pudimos guardar la nota." };
  }
}

export async function toggleMenteeNoteAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const parsed = z
      .object({
        noteId: z.uuid(),
        resolved: z.enum(["true", "false"]),
      })
      .parse({
        noteId: formData.get("noteId"),
        resolved: formData.get("resolved"),
      });
    const session = await requireCurrentSession();
    const organizationId = await resolveDefaultOrganizationId();
    const resolved = parsed.resolved === "true";
    const result = await toggleMenteeFollowUpNoteResolution(
      session.user.id,
      organizationId,
      parsed.noteId,
      resolved,
    );
    revalidateMentoringPaths(result.studentUserId, result.cohortId);
    return {
      status: "success",
      message: resolved ? "Seguimiento marcado como resuelto." : "Seguimiento reabierto.",
    };
  } catch {
    return { status: "error", message: "No pudimos actualizar el estado del seguimiento." };
  }
}

export async function reviewMenteeSubmissionAction(
  _previous: MentoringActionState,
  formData: FormData,
): Promise<MentoringActionState> {
  try {
    const parsed = z
      .object({
        studentUserId: z.uuid(),
        evaluationRunId: z.uuid(),
        outcome: z.enum(["passed", "failed"]),
        reason: z.string().trim().min(10).max(1_000),
      })
      .parse({
        studentUserId: formData.get("studentUserId"),
        evaluationRunId: formData.get("evaluationRunId"),
        outcome: formData.get("outcome"),
        reason: formData.get("reason"),
      });

    const session = await requireCurrentSession();
    const organizationId = await resolveDefaultOrganizationId();
    const result = await reviewMenteeSubmission(session.user.id, organizationId, parsed);
    revalidateMentoringPaths(parsed.studentUserId, result.cohortId);
    return {
      status: "success",
      message: parsed.outcome === "passed" ? "Entrega aprobada." : "Cambios solicitados al estudiante.",
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Agrega una retroalimentación de al menos 10 caracteres." };
    }
    return { status: "error", message: "No pudimos guardar la revisión." };
  }
}
