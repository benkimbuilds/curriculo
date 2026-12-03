import { redirect } from "next/navigation";

import { PartnerDocs } from "@/components/partners/partner-docs";
import { getCurrentSession } from "@/modules/auth/session";
import { hasPermission } from "@/modules/authorization/policy";
import { loadAuthorizationContext } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";

export default async function PartnerDocsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const organizationId = await resolveDefaultOrganizationId();
  const authorization = await loadAuthorizationContext(session.user.id, organizationId);
  if (!hasPermission(authorization, "partner:configure")) {
    const canReview = hasPermission(authorization, "partner:review");
    redirect(canReview ? "/admin/partners" : "/dashboard");
  }

  return <PartnerDocs />;
}
