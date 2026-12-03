"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { ApplicationError } from "@/shared/errors";
import {
  approvePartner,
  createPartnerForDeveloper,
  revokePartner,
  submitPartnerForReview,
  updatePartnerForDeveloper,
} from "./service";

export type PartnerActionState = {
  status: "idle" | "success" | "error";
  message: string;
  partnerId?: string;
};

const initial: PartnerActionState = { status: "idle", message: "" };

const partnerFormSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  iconUrl: z.union([z.literal(""), z.string().trim().url()]).optional(),
  embedMode: z.enum(["iframe", "agent_template"]),
  iframeUrl: z.string().trim().url(),
  agentTemplateKey: z.string().trim().max(80).optional(),
  allowedOrigins: z.string().trim().min(1),
});

function parseOrigins(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

async function requirePartnerSession(permission: "partner:configure" | "partner:review") {
  const session = await getCurrentSession();
  if (!session?.user.emailVerified) {
    throw new ApplicationError("Debes iniciar sesión.", "AUTHENTICATION_REQUIRED", 401);
  }
  const organizationId = await resolveDefaultOrganizationId();
  const authorization = await requirePermission(session.user.id, organizationId, permission);
  return { session, organizationId, authorization };
}

export async function createPartnerAction(
  _previous: PartnerActionState,
  formData: FormData,
): Promise<PartnerActionState> {
  try {
    const { session, organizationId, authorization } = await requirePartnerSession("partner:configure");
    const parsed = partnerFormSchema.parse({
      name: formData.get("name"),
      description: formData.get("description") || undefined,
      iconUrl: formData.get("iconUrl") || "",
      embedMode: formData.get("embedMode") || "iframe",
      iframeUrl: formData.get("iframeUrl"),
      agentTemplateKey: formData.get("agentTemplateKey") || undefined,
      allowedOrigins: formData.get("allowedOrigins"),
    });
    const intent = String(formData.get("intent") ?? "save");
    const partner = await createPartnerForDeveloper({
      organizationId,
      actorUserId: session.user.id,
      authorization,
      name: parsed.name,
      description: parsed.description,
      iconUrl: parsed.iconUrl || undefined,
      embedMode: parsed.embedMode,
      iframeUrl: parsed.iframeUrl,
      agentTemplateKey: parsed.agentTemplateKey,
      allowedOrigins: parseOrigins(parsed.allowedOrigins),
    });
    if (intent === "submit") {
      await submitPartnerForReview({
        partnerId: partner.id,
        actorUserId: session.user.id,
        authorization,
        organizationId,
      });
      revalidatePath("/partner");
      revalidatePath(`/partner/${partner.id}`);
      revalidatePath("/admin/partners");
      return {
        status: "success",
        message: "Integración guardada y enviada a revisión.",
        partnerId: partner.id,
      };
    }
    revalidatePath("/partner");
    revalidatePath("/admin/partners");
    return { status: "success", message: "Integración guardada en borrador.", partnerId: partner.id };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return { status: "error", message: error.message };
    }
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Revisa los campos del formulario." };
    }
    return { status: "error", message: "No pudimos crear el partner." };
  }
}

export async function updatePartnerAction(
  _previous: PartnerActionState,
  formData: FormData,
): Promise<PartnerActionState> {
  try {
    const { session, organizationId, authorization } = await requirePartnerSession("partner:configure");
    const partnerId = String(formData.get("partnerId") ?? "");
    if (!partnerId) return { status: "error", message: "Partner inválido." };
    const parsed = partnerFormSchema.parse({
      name: formData.get("name"),
      description: formData.get("description") || undefined,
      iconUrl: formData.get("iconUrl") || "",
      embedMode: formData.get("embedMode") || "iframe",
      iframeUrl: formData.get("iframeUrl"),
      agentTemplateKey: formData.get("agentTemplateKey") || undefined,
      allowedOrigins: formData.get("allowedOrigins"),
    });
    const intent = String(formData.get("intent") ?? "save");
    await updatePartnerForDeveloper({
      partnerId,
      actorUserId: session.user.id,
      authorization,
      name: parsed.name,
      description: parsed.description,
      iconUrl: parsed.iconUrl || undefined,
      embedMode: parsed.embedMode,
      iframeUrl: parsed.iframeUrl,
      agentTemplateKey: parsed.agentTemplateKey,
      allowedOrigins: parseOrigins(parsed.allowedOrigins),
    });
    if (intent === "submit") {
      await submitPartnerForReview({
        partnerId,
        actorUserId: session.user.id,
        authorization,
        organizationId,
      });
      revalidatePath("/partner");
      revalidatePath(`/partner/${partnerId}`);
      revalidatePath("/admin/partners");
      return { status: "success", message: "Cambios guardados y enviados a revisión." };
    }
    revalidatePath("/partner");
    revalidatePath(`/partner/${partnerId}`);
    revalidatePath("/admin/partners");
    return { status: "success", message: "Partner actualizado." };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return { status: "error", message: error.message };
    }
    if (error instanceof z.ZodError) {
      return { status: "error", message: "Revisa los campos del formulario." };
    }
    return { status: "error", message: "No pudimos actualizar el partner." };
  }
}

export async function submitPartnerAction(
  _previous: PartnerActionState,
  formData: FormData,
): Promise<PartnerActionState> {
  try {
    const { session, organizationId, authorization } = await requirePartnerSession("partner:configure");
    const partnerId = String(formData.get("partnerId") ?? "");
    if (!partnerId) return { status: "error", message: "Partner inválido." };
    await submitPartnerForReview({
      partnerId,
      actorUserId: session.user.id,
      authorization,
      organizationId,
    });
    revalidatePath("/partner");
    revalidatePath(`/partner/${partnerId}`);
    revalidatePath("/admin/partners");
    return { status: "success", message: "Enviado a revisión de administración." };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: "No pudimos enviar el partner a revisión." };
  }
}

export async function approvePartnerAction(
  _previous: PartnerActionState,
  formData: FormData,
): Promise<PartnerActionState> {
  try {
    const { session, organizationId, authorization } = await requirePartnerSession("partner:review");
    const partnerId = String(formData.get("partnerId") ?? "");
    if (!partnerId) return { status: "error", message: "Partner inválido." };
    await approvePartner({
      partnerId,
      actorUserId: session.user.id,
      authorization,
      organizationId,
    });
    revalidatePath("/admin/partners");
    revalidatePath("/partner");
    return { status: "success", message: "Partner aprobado y publicado." };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: "No pudimos aprobar el partner." };
  }
}

export async function revokePartnerAction(
  _previous: PartnerActionState,
  formData: FormData,
): Promise<PartnerActionState> {
  try {
    const { session, organizationId, authorization } = await requirePartnerSession("partner:review");
    const partnerId = String(formData.get("partnerId") ?? "");
    if (!partnerId) return { status: "error", message: "Partner inválido." };
    await revokePartner({
      partnerId,
      actorUserId: session.user.id,
      authorization,
      organizationId,
    });
    revalidatePath("/admin/partners");
    revalidatePath("/partner");
    return { status: "success", message: "Partner revocado. Grants activos invalidados." };
  } catch (error) {
    if (error instanceof ApplicationError) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: "No pudimos revocar el partner." };
  }
}

export { initial as partnerActionInitialState };
