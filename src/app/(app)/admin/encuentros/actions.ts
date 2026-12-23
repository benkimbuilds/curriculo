"use server";

import { revalidatePath } from "next/cache";

import { requireVerifiedSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import {
  EventProposalStateError,
  addStaffMessage,
  decideProposal,
  type ProposalDecision,
} from "@/modules/events/service";
import { parseMessageBody } from "@/modules/events/validation";
import { AuthorizationDeniedError } from "@/shared/errors";

export type AdminEventActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const DECISIONS: Record<ProposalDecision, string> = {
  approve: "Propuesta aprobada. Le avisamos por correo.",
  request_changes: "Pediste ajustes. Le avisamos por correo.",
  reject: "Propuesta marcada como no aprobada.",
};

function revalidateProposal(proposalId: string) {
  revalidatePath("/admin/encuentros");
  revalidatePath(`/admin/encuentros/${proposalId}`);
  revalidatePath("/galeria/encuentros");
  revalidatePath(`/galeria/encuentros/${proposalId}`);
}

function failure(error: unknown, fallback: string): AdminEventActionState {
  if (error instanceof EventProposalStateError) return { status: "error", message: error.message };
  if (error instanceof AuthorizationDeniedError) {
    return { status: "error", message: "Tu cuenta no tiene permiso para administrar eventos." };
  }
  return { status: "error", message: fallback };
}

export async function decideProposalAction(
  _previousState: AdminEventActionState,
  formData: FormData,
): Promise<AdminEventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Inicia sesión de nuevo." };

  const proposalId = String(formData.get("proposalId") ?? "");
  const decision = String(formData.get("decision") ?? "") as ProposalDecision;
  if (!(decision in DECISIONS)) return { status: "error", message: "Elige una decisión." };

  const note = String(formData.get("note") ?? "").trim();
  if (note.length > 2000) return { status: "error", message: "El comentario admite hasta 2000 caracteres." };

  try {
    const organizationId = await resolveDefaultOrganizationId();
    await decideProposal(session.user.id, organizationId, proposalId, decision, {
      dateId: String(formData.get("dateId") ?? "") || undefined,
      note,
    });
  } catch (error) {
    return failure(error, "No pudimos guardar la decisión. Intenta de nuevo.");
  }
  revalidateProposal(proposalId);
  return { status: "success", message: DECISIONS[decision] };
}

export async function sendStaffMessageAction(
  _previousState: AdminEventActionState,
  formData: FormData,
): Promise<AdminEventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Inicia sesión de nuevo." };

  const proposalId = String(formData.get("proposalId") ?? "");
  const body = parseMessageBody(formData);
  if (!body.ok) return { status: "error", message: body.message };

  try {
    const organizationId = await resolveDefaultOrganizationId();
    await addStaffMessage(session.user.id, organizationId, proposalId, body.value);
  } catch (error) {
    return failure(error, "No pudimos enviar el mensaje. Intenta de nuevo.");
  }
  revalidateProposal(proposalId);
  return { status: "success", message: "Mensaje enviado." };
}
