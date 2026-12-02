import Link from "next/link";
import { redirect } from "next/navigation";

import { CountPill } from "@/components/count-pill";
import { ArrowRight, People } from "@/components/icons";
import { PartnerOnboardingWizard } from "@/components/partners/partner-onboarding-wizard";
import { StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { loadAuthorizationContext } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { listDeveloperPartners, type PartnerStatus } from "@/modules/partners";

const statusLabels: Record<PartnerStatus, string> = {
  draft: "Borrador",
  pending_review: "En revisión",
  approved: "Aprobado",
  revoked: "Revocado",
};

const statusTone: Record<PartnerStatus, "neutral" | "warm" | "good" | "alert"> = {
  draft: "neutral",
  pending_review: "warm",
  approved: "good",
  revoked: "alert",
};

export default async function PartnerConsolePage() {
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
  const partners = await listDeveloperPartners(session.user.id, organizationId, authorization);

  if (partners.length === 0) {
    return <PartnerOnboardingWizard />;
  }

  return (
    <div className="app-content app-content--wide partner-console">
      <header className="user-directory__header">
        <div>
          <p className="eyebrow">Partners</p>
          <div className="user-directory__title-row">
            <h1>Integraciones</h1>
            <CountPill icon={<People />}>
              <span>
                {partners.length} {partners.length === 1 ? "activa" : "activas"}
              </span>
            </CountPill>
          </div>
          <p>Gestiona tus embeds y envíos a revisión.</p>
        </div>
        <Link className="button button--primary" href="/partner/nuevo">
          Nueva integración
          <ArrowRight />
        </Link>
      </header>

      <section className="panel partner-admin__panel">
        <ul className="partner-console__cards" style={{ padding: "18px 22px 22px" }}>
          {partners.map((partner) => (
            <li key={partner.id}>
              <Link href={`/partner/${partner.id}`}>
                <strong>{partner.name}</strong>
                <StatusPill tone={statusTone[partner.status]}>
                  {statusLabels[partner.status]}
                </StatusPill>
                <small>{partner.embedMode === "agent_template" ? "Agente" : "Iframe"}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
