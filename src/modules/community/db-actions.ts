"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireCurrentSession } from "@/modules/auth/session";
import { AuthorizationDeniedError } from "@/shared/errors";

import { PeerFeedbackService } from "./feedback-service";
import {
  createGalleryComment,
  createGalleryUpdate,
  cryptoCommunityIds,
  DrizzleContentReportRepository,
  DrizzleGalleryRepository,
  DrizzlePeerFeedbackRepository,
  editGalleryUpdate,
  removeOwnGalleryComment,
  requireCommunityContext,
  systemCommunityClock,
  toggleGalleryBookmark,
  toggleGalleryCommentLike,
  toggleGalleryStar,
  toggleGalleryUpdateLike,
} from "./db-community";
import { getOwnProfile } from "./db-profile";
import { ModerationService } from "./moderation-service";
import type {
  FeedbackNextStep,
  ReportReason,
  RubricFeedbackMark,
} from "./types";
import { CommunityDomainError } from "./types";

export async function updateProfileAction(formData: FormData): Promise<void> {
  const session = await requireCurrentSession();
  await requireCommunityContext(session.user.id, "gallery:read");
  const rawLinkedin = String(formData.get("linkedinUrl") ?? "").trim();
  const rawX = String(formData.get("xHandle") ?? "").trim().replace(/^@/, "");
  const rawInstagram = String(formData.get("instagramHandle") ?? "").trim().replace(/^@/, "");

  const parsed = z
    .object({
      chosenName: z.string().trim().min(2).max(120),
      bio: z.string().trim().max(240),
      githubUsername: z
        .string()
        .trim()
        .max(39)
        .regex(/^$|^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/),
      linkedinUrl: z
        .string()
        .trim()
        .max(200)
        .refine(
          (value) =>
            value === "" ||
            /^https?:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9-_%]+\/?$/i.test(value) ||
            /^[a-zA-Z0-9-]+$/.test(value),
          "LinkedIn inválido",
        ),
      xHandle: z
        .string()
        .trim()
        .max(30)
        .regex(/^$|^[a-zA-Z0-9_]{1,30}$/),
      instagramHandle: z
        .string()
        .trim()
        .max(30)
        .regex(/^$|^[a-zA-Z0-9._]{1,30}$/),
      showSocialLinks: z.boolean(),
      profileVisible: z.boolean(),
    })
    .parse({
      chosenName: formData.get("chosenName"),
      bio: formData.get("bio"),
      githubUsername: formData.get("githubUsername"),
      linkedinUrl: rawLinkedin,
      xHandle: rawX,
      instagramHandle: rawInstagram,
      showSocialLinks: formData.get("showSocialLinks") === "on",
      profileVisible: formData.get("profileVisible") === "verified_users",
    });
  const existing = await getOwnProfile(session.user.id);
  if (parsed.profileVisible && existing.isMinor) {
    throw new AuthorizationDeniedError("profile:publish-minor");
  }
  const normalizedLinkedin =
    parsed.linkedinUrl && !parsed.linkedinUrl.startsWith("http")
      ? `https://linkedin.com/in/${parsed.linkedinUrl}`
      : parsed.linkedinUrl || null;
  const values = {
    chosenName: parsed.chosenName,
    bio: parsed.bio,
    githubUsername: parsed.githubUsername || null,
    linkedinUrl: normalizedLinkedin,
    xHandle: parsed.xHandle || null,
    instagramHandle: parsed.instagramHandle || null,
    showSocialLinks: parsed.profileVisible && !existing.isMinor && parsed.showSocialLinks,
    profileVisible: parsed.profileVisible,
  };
  await db
    .insert(profiles)
    .values({ userId: session.user.id, ...values })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { ...values, updatedAt: new Date() },
    });
  revalidatePath("/perfil");
  revalidatePath("/galeria");
  redirect("/perfil?guardado=1");
}

export async function submitStructuredFeedbackAction(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const session = await requireCurrentSession();
  const context = await requireCommunityContext(
    session.user.id,
    "peer-feedback:create",
  );
  const gallery = new DrizzleGalleryRepository(context.organizationId);
  const entry = await gallery.findById(submissionId);
  if (!entry) throw new Error("PROJECT_NOT_FOUND");
  const marks = new Set<RubricFeedbackMark>([
    "demonstrated",
    "partially_demonstrated",
    "not_yet_demonstrated",
    "not_observed",
  ]);
  const criteria = entry.rubricCriterionIds.map((criterionId) => {
    const value = formData.get(`criterion:${criterionId}`);
    if (typeof value !== "string" || !marks.has(value as RubricFeedbackMark)) {
      throw new Error("INVALID_RUBRIC_MARK");
    }
    return { criterionId, mark: value as RubricFeedbackMark };
  });
  const allowedNextSteps = new Set<FeedbackNextStep>([
    "review_requirements",
    "improve_accessibility",
    "improve_responsiveness",
    "improve_code_clarity",
    "test_edge_cases",
    "ready_for_resubmission",
  ]);
  const nextSteps = formData
    .getAll("nextSteps")
    .filter(
      (value): value is FeedbackNextStep =>
        typeof value === "string" && allowedNextSteps.has(value as FeedbackNextStep),
    );
  const service = new PeerFeedbackService(
    gallery,
    new DrizzlePeerFeedbackRepository(),
    systemCommunityClock,
    cryptoCommunityIds,
    context.flags,
  );
  await service.submit(context.viewer, {
    galleryEntryId: submissionId,
    rubricVersionId: entry.rubricVersionId,
    criteria,
    nextSteps,
  });
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  redirect(`/galeria/${submissionId}?retroalimentacion=1`);
}

export async function reportGalleryEntryAction(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const session = await requireCurrentSession();
  const context = await requireCommunityContext(session.user.id, "gallery:read");
  const reasons = new Set<ReportReason>([
    "harassment",
    "hate_or_discrimination",
    "sexual_content",
    "personal_information",
    "spam",
    "copyright",
    "other_safety_concern",
  ]);
  const reason = formData.get("reason");
  if (typeof reason !== "string" || !reasons.has(reason as ReportReason)) {
    throw new Error("INVALID_REPORT_REASON");
  }
  const rawDetails = formData.get("details");
  const details = typeof rawDetails === "string" ? rawDetails.trim().slice(0, 500) || null : null;
  const service = new ModerationService(
    new DrizzleGalleryRepository(context.organizationId),
    new DrizzleContentReportRepository(),
    systemCommunityClock,
    cryptoCommunityIds,
    context.flags,
  );
  await service.report(context.viewer, submissionId, reason as ReportReason, details);
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/staff/moderacion");
  redirect(`/galeria/${submissionId}?reportado=1`);
}

export async function toggleGalleryBookmarkAction(submissionId: string): Promise<void> {
  const session = await requireCurrentSession();
  try {
    await toggleGalleryBookmark(session.user.id, submissionId);
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?guardado=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
}

export async function toggleGalleryStarAction(formData: FormData): Promise<void> {
  const session = await requireCurrentSession();
  const submissionId = String(formData.get("submissionId") ?? "");
  const returnTo = String(formData.get("returnTo") ?? `/galeria/${submissionId}`);
  if (!submissionId) throw new Error("MISSING_SUBMISSION");
  try {
    await toggleGalleryStar(session.user.id, submissionId);
  } catch (error) {
    if (error instanceof CommunityDomainError && error.message === "OWN_PROJECT_STAR") {
      redirect(withQuery(returnTo, "estrella", "propia"));
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
  redirect(withQuery(returnTo, "estrella", "1"));
}

export async function createGalleryUpdateAction(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const session = await requireCurrentSession();
  const title = String(formData.get("title") ?? "");
  const body = String(formData.get("body") ?? "");
  try {
    await createGalleryUpdate(session.user.id, submissionId, { title, body });
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?hito=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
  redirect(`/galeria/${submissionId}?hito=1`);
}

export async function editGalleryUpdateAction(
  submissionId: string,
  updateId: string,
  formData: FormData,
): Promise<void> {
  const session = await requireCurrentSession();
  const title = String(formData.get("title") ?? "");
  const body = String(formData.get("body") ?? "");
  try {
    await editGalleryUpdate(session.user.id, updateId, { title, body });
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?hito=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
  redirect(`/galeria/${submissionId}?hito=editado`);
}

export async function toggleGalleryCommentLikeAction(
  submissionId: string,
  commentId: string,
): Promise<void> {
  const session = await requireCurrentSession();
  try {
    await toggleGalleryCommentLike(session.user.id, commentId);
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?reaccion=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
}

export async function toggleGalleryUpdateLikeAction(
  submissionId: string,
  updateId: string,
): Promise<void> {
  const session = await requireCurrentSession();
  try {
    await toggleGalleryUpdateLike(session.user.id, submissionId, updateId);
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?reaccion=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
}

export async function createGalleryCommentAction(
  submissionId: string,
  formData: FormData,
): Promise<void> {
  const session = await requireCurrentSession();
  const body = String(formData.get("body") ?? "");
  const rawUpdateId = formData.get("updateId");
  const updateId = typeof rawUpdateId === "string" && rawUpdateId.trim() ? rawUpdateId.trim() : null;
  try {
    await createGalleryComment(session.user.id, submissionId, body, db, updateId);
  } catch (error) {
    if (error instanceof CommunityDomainError) {
      redirect(`/galeria/${submissionId}?comentario=error`);
    }
    throw error;
  }
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
  redirect(`/galeria/${submissionId}?comentario=1`);
}

export async function removeOwnGalleryCommentAction(commentId: string): Promise<void> {
  const session = await requireCurrentSession();
  const { submissionId } = await removeOwnGalleryComment(session.user.id, commentId);
  revalidatePath("/galeria");
  revalidatePath(`/galeria/${submissionId}`);
  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/ver/${submissionId}`);
  redirect(`/galeria/${submissionId}?comentario=eliminado`);
}

function withQuery(path: string, key: string, value: string): string {
  const url = new URL(path, "https://curriculo.local");
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}
