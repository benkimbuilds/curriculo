import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { PartnerForm } from "@/components/partners/partner-form";
import { PartnerSubmitButton } from "@/components/partners/partner-review-actions";
import { PartnerSandboxPreview } from "@/components/partners/partner-sandbox-preview";
import { getCurrentSession } from "@/modules/auth/session";
import { hasPermission } from "@/modules/authorization/policy";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { findPartnerById, isPartnerMember } from "@/modules/partners";

const uuidSchema = z.string().uuid();

const statusLabels = {
  draft: "Borrador",
  pending_review: "En revisión",
  approved: "Aprobado",
  revoked: "Revocado",
} as const;

export default async function PartnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();

  const organizationId = await resolveDefaultOrganizationId();
  const authorization = await requirePermission(session.user.id, organizationId, "partner:configure");
  const partner = await findPartnerById(id);
  if (!partner || partner.organizationId !== organizationId) notFound();

  const member = await isPartnerMember(partner.id, session.user.id);
  if (!member && !hasPermission(authorization, "partner:review")) notFound();

  const canEdit = partner.status !== "approved" || hasPermission(authorization, "partner:review");
  const canSubmit = member && (partner.status === "draft" || partner.status === "revoked");
  const canPreview = member && (partner.sandboxEnabled || partner.status !== "approved");

  return (
    <div className="app-content partner-console">
      <header className="partner-console__detail-header">
        <div>
          <p className="eyebrow">Partners</p>
          <h1>{partner.name}</h1>
          <p className="lede">
            Estado: {statusLabels[partner.status]} · Modalidad:{" "}
            {partner.embedMode === "agent_template" ? "Plantilla de agente" : "Iframe"}
          </p>
        </div>
        <div className="partner-console__detail-actions">
          <Link className="button button--ghost" href="/partner">
            Volver
          </Link>
          {canSubmit ? <PartnerSubmitButton partnerId={partner.id} /> : null}
          {canPreview ? (
            <PartnerSandboxPreview
              embedMode={partner.embedMode}
              partnerId={partner.id}
              partnerName={partner.name}
            />
          ) : null}
        </div>
      </header>

      <section>
        <h2>Configuración</h2>
        <p>Orígenes: {(partner.allowedOrigins ?? []).join(", ") || "—"}</p>
        <p>URL: {partner.iframeUrl || "—"}</p>
      </section>

      {canEdit ? (
        <section>
          <h2>Editar</h2>
          <PartnerForm partner={partner} />
        </section>
      ) : (
        <p>Este partner está aprobado. Pide a un administrador que lo revoque si necesitas editarlo.</p>
      )}
    </div>
  );
}
