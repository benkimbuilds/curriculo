"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { enrollments, submissions } from "@/db/schema";
import { requireVerifiedSession } from "@/modules/auth/session";

export type PresentationActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const MAX_MEDIA_ITEMS = 8;

function parseMediaFromForm(formData: FormData):
  | { ok: true; media: Array<{ url: string; kind: "image" | "video"; device: "web" | "mobile"; caption?: string }> }
  | { ok: false; message: string } {
  const urls = formData.getAll("mediaUrl").map((value) => String(value).trim());
  const devices = formData.getAll("mediaDevice").map((value) => String(value));
  const captions = formData.getAll("mediaCaption").map((value) => String(value).trim());

  const media: Array<{
    url: string;
    kind: "image" | "video";
    device: "web" | "mobile";
    caption?: string;
  }> = [];

  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index];
    if (!url) continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return { ok: false, message: "Usa URLs http(s) para las capturas." };
      }
    } catch {
      return { ok: false, message: "Revisa que cada captura tenga una URL válida." };
    }
    const lower = url.toLowerCase();
    const kind =
      lower.includes("youtube.com/watch") ||
      lower.includes("youtu.be/") ||
      lower.includes("vimeo.com/") ||
      lower.includes("loom.com/share/") ||
      /\.(mp4|webm|mov)(\?|$)/.test(lower)
        ? "video"
        : "image";
    const device = devices[index] === "mobile" ? "mobile" : "web";
    const caption = captions[index] || undefined;
    media.push({ url, kind, device, ...(caption ? { caption } : {}) });
  }

  if (media.length > MAX_MEDIA_ITEMS) {
    return { ok: false, message: `Puedes agregar hasta ${MAX_MEDIA_ITEMS} capturas.` };
  }

  return { ok: true, media };
}

export async function updateProjectPresentationAction(
  _previousState: PresentationActionState,
  formData: FormData,
): Promise<PresentationActionState> {
  const currentSession = await requireVerifiedSession().catch(() => null);
  if (!currentSession) {
    return { status: "error", message: "Verifica tu correo o inicia sesión de nuevo." };
  }

  const submissionId = String(formData.get("submissionId") ?? "").trim();
  if (!submissionId) {
    return { status: "error", message: "No encontramos el proyecto." };
  }

  const rawBrandColor = String(formData.get("brandColor") ?? "").trim();
  const brandColor = rawBrandColor
    ? /^#[0-9a-fA-F]{6}$/.test(rawBrandColor)
      ? rawBrandColor.toUpperCase()
      : null
    : "";
  if (brandColor === null) {
    return { status: "error", message: "El color debe ser un HEX de 6 dígitos, por ejemplo #4F357C." };
  }

  const parsedMedia = parseMediaFromForm(formData);
  if (!parsedMedia.ok) {
    return { status: "error", message: parsedMedia.message };
  }

  const wantsGallery = formData.get("galleryPublished") === "on";

  try {
    const [owned] = await db
      .select({
        id: submissions.id,
        status: submissions.status,
        snapshot: submissions.snapshot,
      })
      .from(submissions)
      .innerJoin(enrollments, eq(enrollments.id, submissions.enrollmentId))
      .where(and(eq(submissions.id, submissionId), eq(enrollments.userId, currentSession.user.id)))
      .limit(1);

    if (!owned) {
      return { status: "error", message: "No encontramos ese proyecto en tu cuenta." };
    }

    if (wantsGallery && owned.status !== "passed") {
      return {
        status: "error",
        message: "Solo puedes publicar en Comunidad un proyecto que ya haya sido aprobado.",
      };
    }

    const previous =
      owned.snapshot && typeof owned.snapshot === "object" && !Array.isArray(owned.snapshot)
        ? { ...(owned.snapshot as Record<string, unknown>) }
        : {};

    const nextSnapshot: Record<string, unknown> = {
      ...previous,
      media: parsedMedia.media,
      galleryPublished: wantsGallery,
    };

    if (brandColor) {
      nextSnapshot.brandColor = brandColor;
    } else {
      delete nextSnapshot.brandColor;
    }

    await db
      .update(submissions)
      .set({ snapshot: nextSnapshot, updatedAt: new Date() })
      .where(eq(submissions.id, submissionId));

    revalidatePath("/mis-proyectos");
    revalidatePath(`/mis-proyectos/${submissionId}`);
    revalidatePath("/galeria");
    revalidatePath(`/galeria/${submissionId}`);
    revalidatePath("/proyectos");

    return {
      status: "success",
      message: wantsGallery
        ? "Presentación guardada y lista para Comunidad."
        : "Presentación guardada. El proyecto sigue privado hasta que lo publiques.",
    };
  } catch {
    return { status: "error", message: "No pudimos guardar la presentación. Intenta de nuevo." };
  }
}
