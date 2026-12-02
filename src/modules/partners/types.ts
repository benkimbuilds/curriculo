export const PARTNER_SCOPES = [
  "profile.display_name",
  "profile.locale",
  "profile.email",
  "learning.enrollment",
  "learning.current_week",
  "learning.progress_summary",
] as const;

export type PartnerScope = (typeof PARTNER_SCOPES)[number];

export const MINOR_BLOCKED_SCOPES: readonly PartnerScope[] = [
  "profile.display_name",
  "profile.locale",
  "profile.email",
];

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

export type PartnerContextDto = {
  partnerId: string;
  grantedAt: string;
  scopes: PartnerScope[];
  profile?: {
    displayName?: string;
    locale?: string;
    email?: string;
  };
  learning?: {
    enrollmentStatus?: string;
    enrollmentMode?: string;
    currentWeek?: number | null;
    completedWeeks?: number[];
    progressSummary?: {
      completedWeekCount: number;
      activeEnrollment: boolean;
    };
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
  const unique = [...new Set(input.filter(isPartnerScope))];
  if (!isMinor) return unique;
  return unique.filter((scope) => !MINOR_BLOCKED_SCOPES.includes(scope));
}
