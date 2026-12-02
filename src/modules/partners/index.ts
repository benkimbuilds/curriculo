export {
  arePartnersEnabled,
  approvePartner,
  createPartnerForDeveloper,
  fetchPartnerContextFromGrant,
  findPartnerById,
  getConsentPreferencesForUser,
  isPartnerMember,
  issuePartnerGrant,
  listDeveloperPartners,
  listLaunchablePartners,
  listReviewQueue,
  revokePartner,
  submitPartnerForReview,
  updatePartnerForDeveloper,
} from "./service";
export {
  MINOR_BLOCKED_SCOPES,
  PARTNER_SCOPES,
  isPartnerScope,
  sanitizeScopes,
  type IssuedGrant,
  type PartnerContextDto,
  type PartnerEmbedMode,
  type PartnerLaunchItem,
  type PartnerRecord,
  type PartnerScope,
  type PartnerStatus,
} from "./types";
export {
  assertHttpsEmbedUrl,
  isUrlAllowedForOrigins,
  normalizeOrigin,
  parseOriginList,
  resolveEmbedTargetOrigin,
} from "./origins";
export { signPartnerGrant, verifyPartnerGrant } from "./jwt";
