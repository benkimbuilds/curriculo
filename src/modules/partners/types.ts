export const PARTNER_SCOPES = ["personal", "curriculum_status"] as const;

export type PartnerScope = (typeof PARTNER_SCOPES)[number];

/** Datos personales no disponibles para menores. */
export const MINOR_BLOCKED_SCOPES: readonly PartnerScope[] = ["personal"];

const LEGACY_SCOPE_ALIASES: Record<string, PartnerScope | null> = {
  "profile.display_name": "personal",
  "profile.email": "personal",
  "profile.locale": null,
  "learning.enrollment": null,
  "learning.current_week": "curriculum_status",
  "learning.progress_summary": "curriculum_status",
};

export function selectablePartnerScopes(isMinor = false): PartnerScope[] {
  return PARTNER_SCOPES.filter((scope) => !(isMinor && MINOR_BLOCKED_SCOPES.includes(scope)));
}

/** @deprecated Prefer baseline fields in context builder; kept for call-site compatibility. */
export const ALWAYS_INCLUDED_PARTNER_SCOPES: readonly PartnerScope[] = [];

export function withAlwaysIncludedScopes(scopes: readonly PartnerScope[], _isMinor = false): PartnerScope[] {
  return [...new Set(scopes)];
}

export type PartnerStatus = "draft" | "pending_review" | "approved" | "revoked";
export type PartnerEmbedMode = "iframe" | "agent_template";
export type PartnerMemberRole = "owner" | "editor";

export type PartnerRecord = {
  id: string;
  organizationId: string;
  slug: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  embedMode: PartnerEmbedMode;
  iframeUrl: string | null;
  agentTemplateKey: string | null;
  allowedOrigins: string[];
  status: PartnerStatus;
  sandboxEnabled: boolean;
  createdByUserId: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type PartnerLaunchItem = {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  embedMode: PartnerEmbedMode;
  iframeUrl: string | null;
  agentTemplateKey: string | null;
  allowedOrigins: string[];
  status: PartnerStatus;
};

/**
 * Contexto mínimo para partners.
 * - profile: identidad (+ locale/inscripción baseline con cualquier grant)
 * - curriculum: posición en el programa (solo con scope curriculum_status)
 */
export type PartnerContextDto = {
  partnerId: string;
  grantedAt: string;
  scopes: PartnerScope[];
  profile?: {
    displayName?: string;
    locale?: string;
    email?: string;
    enrollmentStatus?: string;
    enrollmentMode?: string;
  };
  curriculum?: {
    programName?: string;
    weekNumber?: number | null;
    weekTitle?: string;
    moduleTitle?: string;
    lessonTitle?: string;
    lessonSlug?: string;
  };
};

export type IssuedGrant = {
  grantJwt: string;
  grantId: string;
  jti: string;
  embedUrl: string;
  targetOrigin: string;
  scopes: PartnerScope[];
  expiresAt: string;
};

export function isPartnerScope(value: string): value is PartnerScope {
  return (PARTNER_SCOPES as readonly string[]).includes(value);
}

export function sanitizeScopes(input: readonly string[], isMinor: boolean): PartnerScope[] {
  const mapped: PartnerScope[] = [];
  for (const value of input) {
    if (isPartnerScope(value)) {
      mapped.push(value);
      continue;
    }
    if (value in LEGACY_SCOPE_ALIASES) {
      const alias = LEGACY_SCOPE_ALIASES[value];
      if (alias) mapped.push(alias);
    }
  }
  const unique = [...new Set(mapped)];
  if (isMinor) return unique.filter((scope) => !MINOR_BLOCKED_SCOPES.includes(scope));
  return unique;
}
