import "server-only";

import { and, desc, eq, inArray, or } from "drizzle-orm";

import { db, type Database } from "@/db";
import {
  partnerConsentGrants,
  partnerConsentPreferences,
  partnerMembers,
  partners,
} from "@/db/schema";
import { normalizeOrigin } from "./origins";
import type { PartnerEmbedMode, PartnerMemberRole, PartnerRecord, PartnerStatus } from "./types";

export async function insertPartner(
  input: {
    organizationId: string;
    slug: string;
    name: string;
    description?: string | null;
    iconUrl?: string | null;
    embedMode: PartnerEmbedMode;
    iframeUrl?: string | null;
    agentTemplateKey?: string | null;
    allowedOrigins: string[];
    createdByUserId: string;
  },
  database: Database = db,
): Promise<PartnerRecord> {
  const [row] = await database
    .insert(partners)
    .values({
      organizationId: input.organizationId,
      slug: input.slug,
      name: input.name,
      description: input.description ?? null,
      iconUrl: input.iconUrl ?? null,
      embedMode: input.embedMode,
      iframeUrl: input.iframeUrl ?? null,
      agentTemplateKey: input.agentTemplateKey ?? null,
      allowedOrigins: input.allowedOrigins,
      createdByUserId: input.createdByUserId,
      status: "draft",
      sandboxEnabled: true,
    })
    .returning();
  if (!row) throw new Error("Failed to create partner");
  return row as PartnerRecord;
}

export async function upsertPartnerMember(
  input: { partnerId: string; userId: string; role: PartnerMemberRole },
  database: Database = db,
): Promise<void> {
  await database
    .insert(partnerMembers)
    .values({
      partnerId: input.partnerId,
      userId: input.userId,
      role: input.role,
    })
    .onConflictDoUpdate({
      target: [partnerMembers.partnerId, partnerMembers.userId],
      set: { role: input.role },
    });
}

export async function findPartnerById(
  partnerId: string,
  database: Database = db,
): Promise<PartnerRecord | null> {
  const [row] = await database.select().from(partners).where(eq(partners.id, partnerId)).limit(1);
  return (row as PartnerRecord | undefined) ?? null;
}

export async function findPartnerBySlug(
  organizationId: string,
  slug: string,
  database: Database = db,
): Promise<PartnerRecord | null> {
  const [row] = await database
    .select()
    .from(partners)
    .where(and(eq(partners.organizationId, organizationId), eq(partners.slug, slug)))
    .limit(1);
  return (row as PartnerRecord | undefined) ?? null;
}

export async function listPartnersForMember(
  userId: string,
  organizationId: string,
  database: Database = db,
): Promise<PartnerRecord[]> {
  const rows = await database
    .select({ partner: partners })
    .from(partnerMembers)
    .innerJoin(partners, eq(partners.id, partnerMembers.partnerId))
    .where(and(eq(partnerMembers.userId, userId), eq(partners.organizationId, organizationId)))
    .orderBy(desc(partners.updatedAt));
  return rows.map(({ partner }) => partner as PartnerRecord);
}

export async function listPartnersByStatus(
  organizationId: string,
  statuses: PartnerStatus[],
  database: Database = db,
): Promise<PartnerRecord[]> {
  if (statuses.length === 0) return [];
  const rows = await database
    .select()
    .from(partners)
    .where(and(eq(partners.organizationId, organizationId), inArray(partners.status, statuses)))
    .orderBy(desc(partners.updatedAt));
  return rows as PartnerRecord[];
}

export async function listApprovedLaunchPartners(
  organizationId: string,
  database: Database = db,
): Promise<PartnerRecord[]> {
  return listPartnersByStatus(organizationId, ["approved"], database);
}

/** Unique HTTPS origins from approved or sandbox-enabled partners (for CSP frame-src). */
export async function listPartnerFrameOrigins(database: Database = db): Promise<string[]> {
  const rows = await database
    .select({
      allowedOrigins: partners.allowedOrigins,
    })
    .from(partners)
    .where(or(eq(partners.status, "approved"), eq(partners.sandboxEnabled, true)));

  const origins = new Set<string>();
  for (const row of rows) {
    for (const value of row.allowedOrigins ?? []) {
      const origin = normalizeOrigin(value);
      if (origin) origins.add(origin);
    }
  }
  return [...origins].sort();
}

export async function isPartnerMember(
  partnerId: string,
  userId: string,
  database: Database = db,
): Promise<boolean> {
  const [row] = await database
    .select({ id: partnerMembers.id })
    .from(partnerMembers)
    .where(and(eq(partnerMembers.partnerId, partnerId), eq(partnerMembers.userId, userId)))
    .limit(1);
  return Boolean(row);
}

export async function updatePartner(
  partnerId: string,
  patch: Partial<{
    name: string;
    description: string | null;
    iconUrl: string | null;
    embedMode: PartnerEmbedMode;
    iframeUrl: string | null;
    agentTemplateKey: string | null;
    allowedOrigins: string[];
    status: PartnerStatus;
    sandboxEnabled: boolean;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
  }>,
  database: Database = db,
): Promise<PartnerRecord | null> {
  const [row] = await database
    .update(partners)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(partners.id, partnerId))
    .returning();
  return (row as PartnerRecord | undefined) ?? null;
}

export async function insertConsentGrant(
  input: {
    partnerId: string;
    userId: string;
    scopes: string[];
    expiresAt: Date;
  },
  database: Database = db,
) {
  const [row] = await database
    .insert(partnerConsentGrants)
    .values({
      partnerId: input.partnerId,
      userId: input.userId,
      scopes: input.scopes,
      expiresAt: input.expiresAt,
      status: "active",
    })
    .returning();
  if (!row) throw new Error("Failed to create consent grant");
  return row;
}

export async function findActiveGrantByJti(jti: string, database: Database = db) {
  const [row] = await database
    .select()
    .from(partnerConsentGrants)
    .where(and(eq(partnerConsentGrants.jti, jti), eq(partnerConsentGrants.status, "active")))
    .limit(1);
  return row ?? null;
}

export async function revokeGrantsForPartner(
  partnerId: string,
  database: Database = db,
): Promise<number> {
  const rows = await database
    .update(partnerConsentGrants)
    .set({ status: "revoked", updatedAt: new Date() })
    .where(
      and(eq(partnerConsentGrants.partnerId, partnerId), eq(partnerConsentGrants.status, "active")),
    )
    .returning({ id: partnerConsentGrants.id });
  return rows.length;
}

export async function markGrantConsumed(jti: string, database: Database = db): Promise<void> {
  await database
    .update(partnerConsentGrants)
    .set({ consumedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(partnerConsentGrants.jti, jti), eq(partnerConsentGrants.status, "active")));
}

export async function upsertConsentPreferences(
  input: { partnerId: string; userId: string; scopes: string[] },
  database: Database = db,
): Promise<void> {
  await database
    .insert(partnerConsentPreferences)
    .values({
      partnerId: input.partnerId,
      userId: input.userId,
      scopes: input.scopes,
    })
    .onConflictDoUpdate({
      target: [partnerConsentPreferences.partnerId, partnerConsentPreferences.userId],
      set: { scopes: input.scopes, updatedAt: new Date() },
    });
}

export async function findConsentPreferences(
  partnerId: string,
  userId: string,
  database: Database = db,
) {
  const [row] = await database
    .select()
    .from(partnerConsentPreferences)
    .where(
      and(
        eq(partnerConsentPreferences.partnerId, partnerId),
        eq(partnerConsentPreferences.userId, userId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function deleteConsentPreferences(
  partnerId: string,
  userId: string,
  database: Database = db,
): Promise<boolean> {
  const rows = await database
    .delete(partnerConsentPreferences)
    .where(
      and(
        eq(partnerConsentPreferences.partnerId, partnerId),
        eq(partnerConsentPreferences.userId, userId),
      ),
    )
    .returning({ id: partnerConsentPreferences.id });
  return rows.length > 0;
}

export async function revokeGrantsForPartnerUser(
  partnerId: string,
  userId: string,
  database: Database = db,
): Promise<number> {
  const rows = await database
    .update(partnerConsentGrants)
    .set({ status: "revoked", updatedAt: new Date() })
    .where(
      and(
        eq(partnerConsentGrants.partnerId, partnerId),
        eq(partnerConsentGrants.userId, userId),
        eq(partnerConsentGrants.status, "active"),
      ),
    )
    .returning({ id: partnerConsentGrants.id });
  return rows.length;
}
