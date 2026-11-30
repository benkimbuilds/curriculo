"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireCurrentSession } from "@/modules/auth/session";
import { AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";

import {
  claimModerationReport,
  reportGalleryComment,
  resolveModerationReport,
  restoreModeratedContent,
  type ModerationDecision,
  type ModerationTargetType,
} from "./moderation-hub";
import { CommunityDomainError, type ReportReason } from "./types";

export interface ModerationActionState {
  status: "idle" | "success" | "error";
  message?: string;
  timestamp?: number;
}

const uuidSchema = z.uuid();

const decisionSchema = z.enum(["hide", "remove", "dismiss"]);
const targetTypeSchema = z.enum(["submission", "comment"]);
const reportReasonSchema = z.enum([
  "harassment",
  "hate_or_discrimination",
  "sexual_content",
  "personal_information",
  "spam",
  "copyright",
  "other_safety_concern",
]);

function revalidateModerationPaths(submissionId?: string) {
  revalidatePath("/staff/moderacion");
  revalidatePath("/galeria");
  revalidatePath("/proyectos");
  if (submissionId) {
    revalidatePath(`/galeria/${submissionId}`);
    revalidatePath(`/proyectos/ver/${submissionId}`);
  }
}

function mapActionError(error: unknown, fallback: string): ModerationActionState {
  if (error instanceof AuthorizationDeniedError) {
    return {
      status: "error",
      message: "No tienes permisos para moderar este contenido.",
      timestamp: Date.now(),
    };
  }
  if (error instanceof ResourceNotFoundError) {
    return {
      status: "error",
      message: "No se encontró el contenido o reporte solicitado.",
      timestamp: Date.now(),
    };
  }
  if (error instanceof CommunityDomainError) {
    return { status: "error", message: error.message, timestamp: Date.now() };
  }
  return { status: "error", message: fallback, timestamp: Date.now() };
}

export async function claimModerationReportAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const parsedId = uuidSchema.safeParse(formData.get("reportId"));
  if (!parsedId.success) {
    return { status: "error", message: "Reporte inválido.", timestamp: Date.now() };
  }
  try {
    const { submissionId } = await claimModerationReport({
      actorUserId: session.user.id,
      reportId: parsedId.data,
    });
    revalidateModerationPaths(submissionId);
    return {
      status: "success",
      message: "Caso tomado en revisión.",
      timestamp: Date.now(),
    };
  } catch (error) {
    return mapActionError(error, "No pudimos tomar el caso.");
  }
}

export async function resolveModerationReportAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const parsedId = uuidSchema.safeParse(formData.get("reportId"));
  const parsedDecision = decisionSchema.safeParse(formData.get("decision"));
  if (!parsedId.success || !parsedDecision.success) {
    return {
      status: "error",
      message: "Selecciona una decisión válida.",
      timestamp: Date.now(),
    };
  }
  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 500) : "";

  try {
    const { submissionId, closedCount } = await resolveModerationReport({
      actorUserId: session.user.id,
      reportId: parsedId.data,
      decision: parsedDecision.data as ModerationDecision,
      note: note || null,
    });
    revalidateModerationPaths(submissionId);
    const label =
      parsedDecision.data === "hide"
        ? "Contenido ocultado"
        : parsedDecision.data === "remove"
          ? "Contenido eliminado"
          : "Reporte descartado";
    const suffix =
      closedCount > 1 ? ` (${closedCount} reportes cerrados)` : "";
    return {
      status: "success",
      message: `${label}${suffix}.`,
      timestamp: Date.now(),
    };
  } catch (error) {
    return mapActionError(error, "No pudimos registrar la decisión.");
  }
}

export async function restoreModeratedContentAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const parsedType = targetTypeSchema.safeParse(formData.get("targetType"));
  const parsedId = uuidSchema.safeParse(formData.get("targetId"));
  if (!parsedType.success || !parsedId.success) {
    return { status: "error", message: "Objetivo inválido.", timestamp: Date.now() };
  }
  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 500) : "";

  try {
    const { submissionId } = await restoreModeratedContent({
      actorUserId: session.user.id,
      targetType: parsedType.data as ModerationTargetType,
      targetId: parsedId.data,
      note: note || null,
    });
    revalidateModerationPaths(submissionId);
    return {
      status: "success",
      message:
        parsedType.data === "comment"
          ? "Comentario restaurado en el hilo."
          : "Proyecto restaurado en la galería.",
      timestamp: Date.now(),
    };
  } catch (error) {
    return mapActionError(error, "No pudimos restaurar el contenido.");
  }
}

export async function reportGalleryCommentAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const parsedId = uuidSchema.safeParse(formData.get("commentId"));
  const parsedReason = reportReasonSchema.safeParse(formData.get("reason"));
  if (!parsedId.success || !parsedReason.success) {
    return {
      status: "error",
      message: "Selecciona un motivo válido.",
      timestamp: Date.now(),
    };
  }
  const rawDetails = formData.get("details");
  const details = typeof rawDetails === "string" ? rawDetails.trim().slice(0, 500) : "";

  try {
    const { submissionId } = await reportGalleryComment({
      actorUserId: session.user.id,
      commentId: parsedId.data,
      reason: parsedReason.data as ReportReason,
      details: details || null,
    });
    revalidateModerationPaths(submissionId);
    return {
      status: "success",
      message: "Reporte enviado al equipo de moderación.",
      timestamp: Date.now(),
    };
  } catch (error) {
    return mapActionError(error, "No pudimos enviar el reporte.");
  }
}
