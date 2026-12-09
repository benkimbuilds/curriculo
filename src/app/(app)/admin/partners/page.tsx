import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock3, Layers3, ShieldOff } from "lucide-react";

import { CountPill } from "@/components/count-pill";
import { DataTable } from "@/components/data-table";
import { People } from "@/components/icons";
import {
  PartnerApproveButton,
  PartnerRevokeButton,
} from "@/components/partners/partner-review-actions";
import { StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { listReviewQueue, type PartnerStatus } from "@/modules/partners";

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

const filterOptions: Array<{ value: "" | PartnerStatus; label: string }> = [
  { value: "", label: "Todos" },
  { value: "pending_review", label: "En revisión" },
  { value: "approved", label: "Aprobados" },
  { value: "draft", label: "Borradores" },
  { value: "revoked", label: "Revocados" },
];

function isPartnerStatus(value: string | undefined): value is PartnerStatus {
  return Boolean(value && value in statusLabels);
}

function hostLabel(value: string): string {
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

function shortenUrl(value: string): string {
  try {
    const url = new URL(value);
    const path = url.pathname === "/" ? "" : url.pathname;
    return `${url.host}${path}`;
  } catch {
    return value;
  }
}

export default async function AdminPartnersPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const organizationId = await resolveDefaultOrganizationId();
  const authorization = await requirePermission(session.user.id, organizationId, "partner:review");
  const partners = await listReviewQueue(organizationId, authorization);
  const query = await searchParams;
  const statusFilter = isPartnerStatus(query.estado) ? query.estado : undefined;
  const visible = statusFilter
    ? partners.filter((partner) => partner.status === statusFilter)
    : partners;

  const counts = {
    draft: partners.filter((partner) => partner.status === "draft").length,
    pending_review: partners.filter((partner) => partner.status === "pending_review").length,
    approved: partners.filter((partner) => partner.status === "approved").length,
    revoked: partners.filter((partner) => partner.status === "revoked").length,
  };

  return (
    <div className="app-content app-content--wide partner-admin">
      <header className="user-directory__header">
        <div>
          <p className="eyebrow">Administración</p>
          <div className="user-directory__title-row">
            <h1>Partners</h1>
            <CountPill icon={<People />}>
              <span>
                {partners.length} {partners.length === 1 ? "integración" : "integraciones"}
              </span>
            </CountPill>
          </div>
          <p>
            Revisa orígenes, aprueba publicaciones al launcher y revoca con kill-switch inmediato.
          </p>
        </div>
        <div className="partner-admin__header-actions">
          <Link className="button button--primary" href="/admin/usuarios">
            Asignar rol partner
          </Link>
        </div>
      </header>

      <section aria-label="Indicadores de partners" className="partner-admin__kpis">
        <article className="admin-kpi admin-kpi--highlight">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">En revisión</span>
            <span aria-hidden="true" className="admin-kpi__icon admin-kpi__icon--good">
              <Clock3 strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{counts.pending_review}</strong>
          <div className="admin-kpi__footer">
            <small>Esperan tu aprobación</small>
          </div>
        </article>
        <article className="admin-kpi">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Publicados</span>
            <span aria-hidden="true" className="admin-kpi__icon">
              <CheckCircle2 strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{counts.approved}</strong>
          <div className="admin-kpi__footer">
            <small>Visibles en el launcher</small>
          </div>
        </article>
        <article className="admin-kpi">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Borradores</span>
            <span aria-hidden="true" className="admin-kpi__icon">
              <Layers3 strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{counts.draft}</strong>
          <div className="admin-kpi__footer">
            <small>Aún no enviados</small>
          </div>
        </article>
        <article className="admin-kpi">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Revocados</span>
            <span aria-hidden="true" className="admin-kpi__icon">
              <ShieldOff strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{counts.revoked}</strong>
          <div className="admin-kpi__footer">
            <small>Kill-switch aplicado</small>
          </div>
        </article>
      </section>

      <section className="panel partner-admin__panel">
        <div className="partner-admin__toolbar">
          <div>
            <h2>Cola de gobernanza</h2>
            <p>Filtra por estado y actúa sobre cada integración.</p>
          </div>
          <nav aria-label="Filtrar partners" className="partner-admin__filters">
            {filterOptions.map((option) => {
              const href = option.value ? `/admin/partners?estado=${option.value}` : "/admin/partners";
              const active = (statusFilter ?? "") === option.value;
              const count =
                option.value === ""
                  ? partners.length
                  : counts[option.value as PartnerStatus];
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={active ? "partner-admin__filter is-active" : "partner-admin__filter"}
                  href={href}
                  key={option.label}
                >
                  <span className="partner-admin__filter-label">{option.label}</span>
                  <span className="partner-admin__filter-count">{count}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {visible.length === 0 ? (
          <div className="partner-admin__empty">
            <div className="partner-admin__empty-icon" aria-hidden="true">
              <People />
            </div>
            <h3>
              {statusFilter
                ? `No hay partners en estado “${statusLabels[statusFilter]}”`
                : "Todavía no hay partners"}
            </h3>
            <p>
              {statusFilter
                ? "Cambia el filtro o espera a que un partner developer envíe una integración."
                : "Asigna el rol partner developer. Ellos crean la integración en su consola; tú solo apruebas o revocas aquí."}
            </p>
            {!statusFilter ? (
              <ol className="partner-admin__steps">
                <li>
                  <strong>1. Rol</strong>
                  <span>Otorga <code>partner_developer</code> en Usuarios.</span>
                </li>
                <li>
                  <strong>2. Integración</strong>
                  <span>El partner configura iframe/agente en su consola.</span>
                </li>
                <li>
                  <strong>3. Aprobación</strong>
                  <span>Revisas orígenes y publicas o revocas.</span>
                </li>
              </ol>
            ) : null}
            <div className="partner-admin__empty-actions">
              <Link className="button" href="/admin/usuarios">
                Ir a usuarios
              </Link>
            </div>
          </div>
        ) : (
          <DataTable
            className="partner-admin__table"
            columns={[
              { label: "Integración" },
              { className: "partner-admin__col-status", label: "Estado" },
              { className: "partner-admin__col-mode", label: "Modalidad" },
              { label: "Orígenes" },
              { className: "partner-admin__col-actions", label: "Acciones" },
            ]}
          >
            {visible.map((partner) => {
              const embedLabel = partner.iframeUrl ? shortenUrl(partner.iframeUrl) : "Sin URL de embed";
              const modality =
                partner.embedMode === "agent_template" ? "Plantilla de agente" : "Iframe";
              return (
                <tr key={partner.id}>
                  <td>
                    <div className="partner-admin__identity">
                      {partner.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img alt="" className="partner-admin__icon" height={40} src={partner.iconUrl} width={40} />
                      ) : (
                        <span aria-hidden="true" className="partner-admin__icon-fallback">
                          {partner.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="partner-admin__identity-copy">
                        <strong>{partner.name}</strong>
                        <small title={partner.iframeUrl ?? undefined}>{embedLabel}</small>
                      </div>
                    </div>
                  </td>
                  <td className="partner-admin__col-status">
                    <StatusPill tone={statusTone[partner.status]}>
                      {statusLabels[partner.status]}
                    </StatusPill>
                  </td>
                  <td className="partner-admin__col-mode">
                    <span className="partner-admin__mode">{modality}</span>
                  </td>
                  <td>
                    <div className="partner-admin__origins">
                      {(partner.allowedOrigins ?? []).length === 0 ? (
                        <span className="partner-admin__origins-empty">Sin orígenes</span>
                      ) : (
                        (partner.allowedOrigins ?? []).map((origin) => (
                          <code key={origin} title={origin}>
                            {hostLabel(origin)}
                          </code>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="partner-admin__col-actions">
                    <div className="partner-admin__actions">
                      {partner.status === "pending_review" || partner.status === "revoked" ? (
                        <PartnerApproveButton compact partnerId={partner.id} />
                      ) : null}
                      {partner.status === "approved" || partner.status === "pending_review" ? (
                        <PartnerRevokeButton compact partnerId={partner.id} />
                      ) : null}
                      <Link
                        className="button button--ghost partner-admin__action-btn"
                        href={`/partner/${partner.id}`}
                      >
                        Abrir
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </section>
    </div>
  );
}
