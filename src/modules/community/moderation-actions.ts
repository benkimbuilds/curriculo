"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireCurrentSession } from "@/modules/auth/session";
import { AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";

import {
  claimModerationCase,
  reportGalleryComment,
  resolveModerationCase,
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
      message: "No se encontró el contenido solicitado.",
      timestamp: Date.now(),
    };
  }
  if (error instanceof CommunityDomainError) {
    return { status: "error", message: error.message, timestamp: Date.now() };
  }
  return { status: "error", message: fallback, timestamp: Date.now() };
}

function readTarget(formData: FormData) {
  const targetType = targetTypeSchema.safeParse(formData.get("targetType"));
  const targetId = uuidSchema.safeParse(formData.get("targetId"));
  if (!targetType.success || !targetId.success) return null;
  return {
    targetType: targetType.data as ModerationTargetType,
    targetId: targetId.data,
  };
}

function readNote(formData: FormData): string | null {
  const raw = formData.get("note");
  const note = typeof raw === "string" ? raw.trim().slice(0, 500) : "";
  return note || null;
}

export async function claimModerationCaseAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const target = readTarget(formData);
  if (!target) {
    return { status: "error", message: "Caso inválido.", timestamp: Date.now() };
  }
  try {
    const { submissionId, claimedNow } = await claimModerationCase({
      actorUserId: session.user.id,
      targetType: target.targetType,
      targetId: target.targetId,
    });
    if (claimedNow) revalidateModerationPaths(submissionId);
    return { status: "success", timestamp: Date.now() };
  } catch (error) {
    return mapActionError(error, "No pudimos tomar el caso.");
  }
}

export async function resolveModerationCaseAction(
  _prevState: ModerationActionState,
  formData: FormData,
): Promise<ModerationActionState> {
  const session = await requireCurrentSession();
  const target = readTarget(formData);
  const parsedDecision = decisionSchema.safeParse(formData.get("decision"));
  if (!target || !parsedDecision.success) {
    return {
      status: "error",
      message: "Selecciona una decisión válida.",
      timestamp: Date.now(),
    };
  }

  try {
    const { submissionId, closedCount } = await resolveModerationCase({
      actorUserId: session.user.id,
      targetType: target.targetType,
      targetId: target.targetId,
      decision: parsedDecision.data as ModerationDecision,
      note: readNote(formData),
    });
    revalidateModerationPaths(submissionId);
    const label =
      parsedDecision.data === "hide"
        ? "Contenido ocultado"
        : parsedDecision.data === "remove"
          ? "Contenido eliminado"
          : "Caso descartado";
    const suffix = closedCount > 1 ? ` · ${closedCount} reportes cerrados` : "";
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
  const target = readTarget(formData);
  if (!target) {
    return { status: "error", message: "Objetivo inválido.", timestamp: Date.now() };
  }

  try {
    const { submissionId } = await restoreModeratedContent({
      actorUserId: session.user.id,
      targetType: target.targetType,
      targetId: target.targetId,
      note: readNote(formData),
    });
    revalidateModerationPaths(submissionId);
    return {
      status: "success",
      message:
        target.targetType === "comment"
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
