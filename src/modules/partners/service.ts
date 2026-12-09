import "server-only";

import { eq } from "drizzle-orm";

import { db, type Database } from "@/db";
import { featureFlags, profiles } from "@/db/schema";
import { recordAuditEvent } from "@/modules/audit/service";
import { canLaunchPartners, hasPermission, type AuthorizationContext } from "@/modules/authorization/policy";
import { getEnvironment } from "@/shared/env";
import { ApplicationError, AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";
import { buildPartnerContext } from "./context";
import { signPartnerGrant, verifyPartnerGrant } from "./jwt";
import {
  assertHttpsEmbedUrl,
  isUrlAllowedForOrigins,
  parseOriginList,
  resolveEmbedTargetOrigin,
} from "./origins";
import {
  findActiveGrantByJti,
  deleteConsentPreferences,
  findConsentPreferences,
  findPartnerById,
  findPartnerBySlug,
  insertConsentGrant,
  insertPartner,
  isPartnerMember,
  listApprovedLaunchPartners,
  listPartnersByStatus,
  listPartnersForMember,
  markGrantConsumed,
  revokeGrantsForPartner,
  revokeGrantsForPartnerUser,
  updatePartner,
  upsertConsentPreferences,
  upsertPartnerMember,
} from "./repository";
import {
  sanitizeScopes,
  type IssuedGrant,
  type PartnerEmbedMode,
  type PartnerLaunchItem,
  type PartnerRecord,
  type PartnerScope,
} from "./types";

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export async function arePartnersEnabled(database: Database = db): Promise<boolean> {
  if (!getEnvironment().PARTNERS_ENABLED) return false;
  const [flag] = await database
    .select({ enabled: featureFlags.enabled })
    .from(featureFlags)
    .where(eq(featureFlags.key, "partners_enabled"))
    .limit(1);
  return flag?.enabled === true;
}

function requireConfigure(context: AuthorizationContext) {
  if (!hasPermission(context, "partner:configure")) {
    throw new AuthorizationDeniedError("partner:configure");
  }
}

function requirePartnerDeveloper(context: AuthorizationContext) {
  requireConfigure(context);
  if (!context.organizationRoles.includes("partner_developer")) {
    throw new AuthorizationDeniedError("partner_developer");
  }
}

function requireReview(context: AuthorizationContext) {
  if (!hasPermission(context, "partner:review")) {
    throw new AuthorizationDeniedError("partner:review");
  }
}

function validatePartnerEmbed(input: {
  embedMode: PartnerEmbedMode;
  iframeUrl: string | null | undefined;
  allowedOrigins: string[];
}) {
  const origins = parseOriginList(input.allowedOrigins);
  if (origins.length === 0) {
    throw new ApplicationError("Debes indicar al menos un origen permitido.", "PARTNER_ORIGINS_REQUIRED", 400);
  }
  if (!input.iframeUrl) {
    throw new ApplicationError("La URL del iframe es obligatoria.", "PARTNER_IFRAME_REQUIRED", 400);
  }
  if (!assertHttpsEmbedUrl(input.iframeUrl)) {
    throw new ApplicationError(
      "La URL del iframe debe ser HTTPS pública (sin localhost).",
      "PARTNER_IFRAME_INVALID",
      400,
    );
  }
  if (!isUrlAllowedForOrigins(input.iframeUrl, origins)) {
    throw new ApplicationError(
      "La URL del iframe debe pertenecer a uno de los orígenes permitidos.",
      "PARTNER_IFRAME_ORIGIN_MISMATCH",
      400,
    );
  }
  return origins;
}

export async function createPartnerForDeveloper(input: {
  organizationId: string;
  actorUserId: string;
  authorization: AuthorizationContext;
  name: string;
  description?: string;
  iconUrl?: string;
  embedMode: PartnerEmbedMode;
  iframeUrl?: string;
  agentTemplateKey?: string;
  allowedOrigins: string[];
  database?: Database;
}): Promise<PartnerRecord> {
  requirePartnerDeveloper(input.authorization);
  const database = input.database ?? db;
  const origins = validatePartnerEmbed({
    embedMode: input.embedMode,
    iframeUrl: input.iframeUrl,
    allowedOrigins: input.allowedOrigins,
  });
  let slug = slugify(input.name) || `partner-${Date.now()}`;
  if (await findPartnerBySlug(input.organizationId, slug, database)) {
    slug = `${slug}-${Date.now().toString(36)}`.slice(0, 80);
  }

  const partner = await insertPartner(
    {
      organizationId: input.organizationId,
      slug,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      iconUrl: input.iconUrl?.trim() || null,
      embedMode: input.embedMode,
      iframeUrl: input.iframeUrl?.trim() || null,
      agentTemplateKey: input.agentTemplateKey?.trim() || null,
      allowedOrigins: origins,
      createdByUserId: input.actorUserId,
    },
    database,
  );
  await upsertPartnerMember(
    { partnerId: partner.id, userId: input.actorUserId, role: "owner" },
    database,
  );
  await recordAuditEvent(database, {
    eventType: "partner.created",
    subjectType: "partner",
    subjectId: partner.id,
    actorUserId: input.actorUserId,
    organizationId: input.organizationId,
  });
  return partner;
}

export async function updatePartnerForDeveloper(input: {
  partnerId: string;
  actorUserId: string;
  authorization: AuthorizationContext;
  name: string;
  description?: string;
  iconUrl?: string;
  embedMode: PartnerEmbedMode;
  iframeUrl?: string;
  agentTemplateKey?: string;
  allowedOrigins: string[];
  database?: Database;
}): Promise<PartnerRecord> {
  requireConfigure(input.authorization);
  const database = input.database ?? db;
  const existing = await findPartnerById(input.partnerId, database);
  if (!existing) throw new ResourceNotFoundError("Partner");
  const member = await isPartnerMember(input.partnerId, input.actorUserId, database);
  const canReview = hasPermission(input.authorization, "partner:review");
  if (!member && !canReview) throw new AuthorizationDeniedError("partner:configure");
  if (existing.status === "approved" && !canReview) {
    throw new ApplicationError(
      "Un partner aprobado solo puede editarse tras revocarlo o con revisión admin.",
      "PARTNER_LOCKED",
      400,
    );
  }

  const origins = validatePartnerEmbed({
    embedMode: input.embedMode,
    iframeUrl: input.iframeUrl,
    allowedOrigins: input.allowedOrigins,
  });

  const nextStatus = existing.status === "approved" ? existing.status : "draft";
  const updated = await updatePartner(
    input.partnerId,
    {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      iconUrl: input.iconUrl?.trim() || null,
      embedMode: input.embedMode,
      iframeUrl: input.iframeUrl?.trim() || null,
      agentTemplateKey: input.agentTemplateKey?.trim() || null,
      allowedOrigins: origins,
      status: nextStatus,
    },
    database,
  );
  if (!updated) throw new ResourceNotFoundError("Partner");
  return updated;
}

export async function submitPartnerForReview(input: {
  partnerId: string;
  actorUserId: string;
  authorization: AuthorizationContext;
  organizationId: string;
  database?: Database;
}): Promise<PartnerRecord> {
  requireConfigure(input.authorization);
  const database = input.database ?? db;
  const existing = await findPartnerById(input.partnerId, database);
  if (!existing) throw new ResourceNotFoundError("Partner");
  if (!(await isPartnerMember(input.partnerId, input.actorUserId, database))) {
    throw new AuthorizationDeniedError("partner:configure");
  }
  if (existing.status !== "draft" && existing.status !== "revoked") {
    throw new ApplicationError("Solo partners en borrador o revocados pueden enviarse a revisión.", "PARTNER_BAD_STATUS", 400);
  }
  validatePartnerEmbed({
    embedMode: existing.embedMode,
    iframeUrl: existing.iframeUrl,
    allowedOrigins: existing.allowedOrigins,
  });
  const updated = await updatePartner(input.partnerId, { status: "pending_review" }, database);
  if (!updated) throw new ResourceNotFoundError("Partner");
  await recordAuditEvent(database, {
    eventType: "partner.submitted",
    subjectType: "partner",
    subjectId: updated.id,
    actorUserId: input.actorUserId,
    organizationId: input.organizationId,
  });
  return updated;
}

export async function approvePartner(input: {
  partnerId: string;
  actorUserId: string;
  authorization: AuthorizationContext;
  organizationId: string;
  database?: Database;
}): Promise<PartnerRecord> {
  requireReview(input.authorization);
  const database = input.database ?? db;
  const existing = await findPartnerById(input.partnerId, database);
  if (!existing) throw new ResourceNotFoundError("Partner");
  if (existing.status !== "pending_review" && existing.status !== "revoked") {
    throw new ApplicationError("Solo partners en revisión o revocados pueden aprobarse.", "PARTNER_BAD_STATUS", 400);
  }
  validatePartnerEmbed({
    embedMode: existing.embedMode,
    iframeUrl: existing.iframeUrl,
    allowedOrigins: existing.allowedOrigins,
  });
  const updated = await updatePartner(
    input.partnerId,
    {
      status: "approved",
      reviewedByUserId: input.actorUserId,
      reviewedAt: new Date(),
      sandboxEnabled: false,
    },
    database,
  );
  if (!updated) throw new ResourceNotFoundError("Partner");
  await recordAuditEvent(database, {
    eventType: "partner.approved",
    subjectType: "partner",
    subjectId: updated.id,
    actorUserId: input.actorUserId,
    organizationId: input.organizationId,
  });
  return updated;
}

export async function revokePartner(input: {
  partnerId: string;
  actorUserId: string;
  authorization: AuthorizationContext;
  organizationId: string;
  database?: Database;
}): Promise<PartnerRecord> {
  requireReview(input.authorization);
  const database = input.database ?? db;
  const existing = await findPartnerById(input.partnerId, database);
  if (!existing) throw new ResourceNotFoundError("Partner");
  const updated = await updatePartner(
    input.partnerId,
    {
      status: "revoked",
      reviewedByUserId: input.actorUserId,
      reviewedAt: new Date(),
    },
    database,
  );
  if (!updated) throw new ResourceNotFoundError("Partner");
  await revokeGrantsForPartner(input.partnerId, database);
  await recordAuditEvent(database, {
    eventType: "partner.revoked",
    subjectType: "partner",
    subjectId: updated.id,
    actorUserId: input.actorUserId,
    organizationId: input.organizationId,
  });
  return updated;
}

export async function listDeveloperPartners(
  userId: string,
  organizationId: string,
  authorization: AuthorizationContext,
  database: Database = db,
): Promise<PartnerRecord[]> {
  requirePartnerDeveloper(authorization);
  return listPartnersForMember(userId, organizationId, database);
}

export async function listReviewQueue(
  organizationId: string,
  authorization: AuthorizationContext,
  database: Database = db,
): Promise<PartnerRecord[]> {
  requireReview(authorization);
  return listPartnersByStatus(
    organizationId,
    ["draft", "pending_review", "approved", "revoked"],
    database,
  );
}

export async function listLaunchablePartners(
  organizationId: string,
  roles: AuthorizationContext["organizationRoles"],
  database: Database = db,
): Promise<PartnerLaunchItem[]> {
  if (!(await arePartnersEnabled(database))) return [];
  if (!canLaunchPartners(roles)) return [];
  const rows = await listApprovedLaunchPartners(organizationId, database);
  return rows.map((partner) => ({
    id: partner.id,
    name: partner.name,
    description: partner.description,
    iconUrl: partner.iconUrl,
    embedMode: partner.embedMode,
    iframeUrl: partner.iframeUrl,
    agentTemplateKey: partner.agentTemplateKey,
    allowedOrigins: partner.allowedOrigins,
    status: partner.status,
  }));
}

async function loadIsMinor(userId: string, database: Database): Promise<boolean> {
  const [profile] = await database
    .select({ isMinor: profiles.isMinor })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  // Edad la supervisa Iquiti: solo bloqueamos PII si el perfil está marcado explícitamente como menor.
  return profile?.isMinor === true;
}

export async function issuePartnerGrant(input: {
  partnerId: string;
  userId: string;
  organizationId: string;
  roles: AuthorizationContext["organizationRoles"];
  requestedScopes: readonly string[];
  preview?: boolean;
  database?: Database;
}): Promise<IssuedGrant> {
  const database = input.database ?? db;
  if (!(await arePartnersEnabled(database))) {
    throw new ApplicationError("Partners no está habilitado.", "PARTNERS_DISABLED", 403);
  }

  const partner = await findPartnerById(input.partnerId, database);
  if (!partner || partner.organizationId !== input.organizationId) {
    throw new ResourceNotFoundError("Partner");
  }

  const isPreview = input.preview === true;
  if (isPreview) {
    if (!(await isPartnerMember(partner.id, input.userId, database))) {
      throw new AuthorizationDeniedError("partner:configure");
    }
    if (!partner.sandboxEnabled && partner.status === "approved") {
      throw new ApplicationError("Sandbox no disponible para este partner.", "PARTNER_SANDBOX_DISABLED", 400);
    }
  } else {
    if (!canLaunchPartners(input.roles)) {
      throw new AuthorizationDeniedError("partner:launch");
    }
    if (partner.status !== "approved") {
      throw new ApplicationError("Este partner no está disponible.", "PARTNER_NOT_APPROVED", 403);
    }
  }

  const isMinor = await loadIsMinor(input.userId, database);
  const scopes = sanitizeScopes(input.requestedScopes, isMinor);
  const env = getEnvironment();
  const expiresAt = new Date(Date.now() + env.PARTNER_GRANT_TTL_SECONDS * 1000);
  const grant = await insertConsentGrant(
    {
      partnerId: partner.id,
      userId: input.userId,
      scopes,
      expiresAt,
    },
    database,
  );

  await upsertConsentPreferences(
    { partnerId: partner.id, userId: input.userId, scopes },
    database,
  );

  const embedUrl = partner.iframeUrl;
  if (!embedUrl) {
    throw new ApplicationError("Partner sin URL de embed.", "PARTNER_IFRAME_REQUIRED", 400);
  }
  const targetOrigin = resolveEmbedTargetOrigin(embedUrl, partner.allowedOrigins);
  if (!targetOrigin) {
    throw new ApplicationError("Origen de embed inválido.", "PARTNER_ORIGIN_INVALID", 400);
  }

  const grantJwt = signPartnerGrant({
    partnerId: partner.id,
    userId: input.userId,
    jti: grant.jti,
    scopes,
  });

  await recordAuditEvent(database, {
    eventType: scopes.length > 0 ? "partner.consent.granted" : "partner.consent.denied",
    subjectType: "partner",
    subjectId: partner.id,
    actorUserId: input.userId,
    organizationId: input.organizationId,
    metadata: { scopes, preview: isPreview },
  });
  await recordAuditEvent(database, {
    eventType: "partner.grant.issued",
    subjectType: "partner_grant",
    subjectId: grant.id,
    actorUserId: input.userId,
    organizationId: input.organizationId,
    metadata: { partnerId: partner.id, scopes, jti: grant.jti },
  });

  return {
    grantJwt,
    grantId: grant.id,
    jti: grant.jti,
    embedUrl,
    targetOrigin,
    scopes,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function fetchPartnerContextFromGrant(input: {
  authorizationHeader: string | null;
  database?: Database;
}) {
  const database = input.database ?? db;
  const header = input.authorizationHeader ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    throw new ApplicationError("Bearer grant requerido.", "GRANT_REQUIRED", 401);
  }

  let claims;
  try {
    claims = verifyPartnerGrant(match[1]);
  } catch {
    throw new ApplicationError("Grant inválido o expirado.", "GRANT_INVALID", 401);
  }

  const grant = await findActiveGrantByJti(claims.jti, database);
  if (!grant) {
    throw new ApplicationError("Grant revocado o inexistente.", "GRANT_REVOKED", 401);
  }
  if (grant.expiresAt.getTime() <= Date.now()) {
    throw new ApplicationError("Grant expirado.", "GRANT_EXPIRED", 401);
  }
  if (grant.partnerId !== claims.partnerId || grant.userId !== claims.sub) {
    throw new ApplicationError("Grant no coincide.", "GRANT_MISMATCH", 401);
  }

  const partner = await findPartnerById(grant.partnerId, database);
  if (!partner || (partner.status !== "approved" && !partner.sandboxEnabled)) {
    throw new ApplicationError("Partner no disponible.", "PARTNER_UNAVAILABLE", 403);
  }

  const scopes = sanitizeScopes(grant.scopes as string[], false) as PartnerScope[];
  // Re-check minor at fetch time for PII
  const isMinor = await loadIsMinor(grant.userId, database);
  const effectiveScopes = sanitizeScopes(scopes, isMinor);

  const context = await buildPartnerContext({
    partnerId: partner.id,
    userId: grant.userId,
    scopes: effectiveScopes,
    database,
  });

  await markGrantConsumed(claims.jti, database);
  await recordAuditEvent(database, {
    eventType: "partner.context.fetched",
    subjectType: "partner",
    subjectId: partner.id,
    actorUserId: grant.userId,
    organizationId: partner.organizationId,
    metadata: { jti: claims.jti, scopes: effectiveScopes },
  });

  return context;
}

export async function getConsentPreferencesForUser(
  partnerId: string,
  userId: string,
  database: Database = db,
) {
  return findConsentPreferences(partnerId, userId, database);
}

export async function revokeConsentForUser(input: {
  partnerId: string;
  userId: string;
  organizationId: string;
  database?: Database;
}): Promise<{ revokedGrants: number; clearedPreferences: boolean }> {
  const database = input.database ?? db;
  const partner = await findPartnerById(input.partnerId, database);
  if (!partner) throw new ResourceNotFoundError("Partner");

  const clearedPreferences = await deleteConsentPreferences(
    input.partnerId,
    input.userId,
    database,
  );
  const revokedGrants = await revokeGrantsForPartnerUser(
    input.partnerId,
    input.userId,
    database,
  );

  await recordAuditEvent(database, {
    eventType: "partner.consent.revoked",
    subjectType: "partner",
    subjectId: input.partnerId,
    actorUserId: input.userId,
    organizationId: input.organizationId,
    metadata: { revokedGrants, clearedPreferences },
  });

  return { revokedGrants, clearedPreferences };
}

export { findPartnerById, isPartnerMember };
