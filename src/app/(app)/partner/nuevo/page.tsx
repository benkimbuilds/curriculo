import { redirect } from "next/navigation";

import { PartnerOnboardingWizard } from "@/components/partners/partner-onboarding-wizard";
import { getCurrentSession } from "@/modules/auth/session";
import { loadAuthorizationContext } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { listDeveloperPartners } from "@/modules/partners";

export default async function NewPartnerPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const organizationId = await resolveDefaultOrganizationId();
  const authorization = await loadAuthorizationContext(session.user.id, organizationId);
  if (!authorization.organizationRoles.includes("partner_developer")) {
    const canReview =
      authorization.organizationRoles.includes("administrator") ||
      authorization.organizationRoles.includes("developer_administrator");
    redirect(canReview ? "/admin/partners" : "/dashboard");
  }

  // Sin integraciones previas, el onboarding vive en /partner.
  const existing = await listDeveloperPartners(session.user.id, organizationId, authorization);
  if (existing.length === 0) redirect("/partner");

  return <PartnerOnboardingWizard />;
}
