import {
  MINOR_BLOCKED_SCOPES,
  PARTNER_SCOPES,
  type PartnerScope,
} from "@/modules/partners/types";
import { partnerScopeLabels } from "./partner-scope-labels";

export type PartnerScopeGroupId = PartnerScope;

export type PartnerScopeGroup = {
  id: PartnerScopeGroupId;
  label: string;
  detail: string;
  help: string;
  scopes: readonly PartnerScope[];
  includesCurriculum?: boolean;
};

export const PARTNER_SCOPE_GROUPS: readonly PartnerScopeGroup[] = PARTNER_SCOPES.map((scope) => ({
  id: scope,
  label: partnerScopeLabels[scope].label,
  detail: partnerScopeLabels[scope].detail,
  help: partnerScopeLabels[scope].help,
  scopes: [scope],
  includesCurriculum: scope === "curriculum_status",
}));

export function visiblePartnerScopeGroups(isMinor = false): PartnerScopeGroup[] {
  return PARTNER_SCOPE_GROUPS.filter(
    (group) => !(isMinor && MINOR_BLOCKED_SCOPES.includes(group.id)),
  );
}

export function isScopeGroupEnabled(
  group: PartnerScopeGroup,
  scopes: readonly PartnerScope[],
  _includeCurriculum?: boolean,
): boolean {
  return scopes.includes(group.id);
}

export function toggleScopeGroup(
  group: PartnerScopeGroup,
  scopes: readonly PartnerScope[],
  includeCurriculum = false,
  _trackCurriculum = false,
): { scopes: PartnerScope[]; includeCurriculum: boolean } {
  const enabled = scopes.includes(group.id);
  if (enabled) {
    return {
      scopes: scopes.filter((scope) => scope !== group.id),
      includeCurriculum: group.includesCurriculum ? false : includeCurriculum,
    };
  }
  return {
    scopes: [...new Set([...scopes, group.id])],
    includeCurriculum: group.includesCurriculum ? true : includeCurriculum,
  };
}

export function scopesFromGroups(input: {
  includePersonal: boolean;
  includeCurriculumStatus: boolean;
  isMinor?: boolean;
}): PartnerScope[] {
  const scopes: PartnerScope[] = [];
  if (input.includePersonal && !(input.isMinor && MINOR_BLOCKED_SCOPES.includes("personal"))) {
    scopes.push("personal");
  }
  if (input.includeCurriculumStatus) scopes.push("curriculum_status");
  return scopes;
}

export function groupsFromContext(input: {
  scopes: readonly PartnerScope[];
  hasCurriculum?: boolean;
  hasPersonalData?: boolean;
}): { includePersonal: boolean; includeCurriculumStatus: boolean } {
  return {
    includePersonal:
      input.scopes.includes("personal") || Boolean(input.hasPersonalData),
    includeCurriculumStatus:
      input.scopes.includes("curriculum_status") || Boolean(input.hasCurriculum),
  };
}
