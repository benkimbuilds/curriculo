"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireVerifiedSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { getEventKind } from "@/modules/events/catalog";
import {
  EventProposalStateError,
  addProposerMessage,
  cancelProposal,
  createEventProposal,
  getProposalForProposer,
  updateProposalDates,
} from "@/modules/events/service";
import { parseEventProposal, parseMessageBody, parseProposedSlots } from "@/modules/events/validation";
import { AuthorizationDeniedError } from "@/shared/errors";

export type EventActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

function revalidateProposal(proposalId: string) {
  revalidatePath("/galeria/encuentros");
  revalidatePath(`/galeria/encuentros/${proposalId}`);
  revalidatePath("/admin/encuentros");
  revalidatePath(`/admin/encuentros/${proposalId}`);
}

function failure(error: unknown, fallback: string): EventActionState {
  if (error instanceof EventProposalStateError) return { status: "error", message: error.message };
  if (error instanceof AuthorizationDeniedError) {
    return { status: "error", message: "Tu cuenta no tiene permiso para proponer eventos." };
  }
  return { status: "error", message: fallback };
}

export async function createEventProposalAction(
  _previousState: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Verifica tu correo o inicia sesión de nuevo." };

  const parsed = parseEventProposal(formData);
  if (!parsed.ok) return { status: "error", message: parsed.message };

  let proposalId: string;
  try {
    const organizationId = await resolveDefaultOrganizationId();
    proposalId = await createEventProposal(session.user.id, organizationId, parsed.value);
  } catch (error) {
    return failure(error, "No pudimos enviar tu propuesta. Intenta de nuevo.");
  }

  revalidateProposal(proposalId);
  redirect(`/galeria/encuentros/${proposalId}?enviada=1`);
}

export async function sendProposerMessageAction(
  _previousState: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Verifica tu correo o inicia sesión de nuevo." };

  const proposalId = String(formData.get("proposalId") ?? "");
  const body = parseMessageBody(formData);
  if (!body.ok) return { status: "error", message: body.message };

  try {
    await addProposerMessage(session.user.id, proposalId, body.value);
  } catch (error) {
    return failure(error, "No pudimos enviar tu mensaje. Intenta de nuevo.");
  }
  revalidateProposal(proposalId);
  return { status: "success", message: "Mensaje enviado al equipo." };
}

export async function updateProposalDatesAction(
  _previousState: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Verifica tu correo o inicia sesión de nuevo." };

  const proposalId = String(formData.get("proposalId") ?? "");
  const proposal = await getProposalForProposer(session.user.id, proposalId);
  const kind = getEventKind(proposal?.kind);
  if (!proposal || !kind) return { status: "error", message: "No encontramos esa propuesta." };

  const slots = parseProposedSlots(formData, kind);
  if (!slots.ok) return { status: "error", message: slots.message };

  try {
    await updateProposalDates(session.user.id, proposalId, slots.value);
  } catch (error) {
    return failure(error, "No pudimos actualizar las fechas. Intenta de nuevo.");
  }
  revalidateProposal(proposalId);
  return { status: "success", message: "Fechas actualizadas. Tu propuesta volvió a revisión." };
}

export async function cancelProposalAction(
  _previousState: EventActionState,
  formData: FormData,
): Promise<EventActionState> {
  const session = await requireVerifiedSession().catch(() => null);
  if (!session) return { status: "error", message: "Verifica tu correo o inicia sesión de nuevo." };

  const proposalId = String(formData.get("proposalId") ?? "");
  try {
    await cancelProposal(session.user.id, proposalId);
  } catch (error) {
    return failure(error, "No pudimos cancelar la propuesta. Intenta de nuevo.");
  }
  revalidateProposal(proposalId);
  return { status: "success", message: "Cancelaste la propuesta." };
}
