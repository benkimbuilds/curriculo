import {
  CheckCircle2,
  EyeOff,
  Flag,
  History,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DataTable } from "@/components/data-table";
import {
  FilterBar,
  FilterSearchInput,
  FilterSelect,
  FilterSubmitButton,
} from "@/components/filter-controls";
import { ArrowRight, ExternalLink, Warning } from "@/components/icons";
import { TablePagination } from "@/components/table-pagination";
import { Avatar, EmptyState, StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import {
  loadModerationHubData,
  MODERATION_ACTION_LABELS,
  REPORT_REASON_LABELS,
  type ModerationHubView,
  type ModerationQueueStatusFilter,
  type ModerationTargetFilter,
} from "@/modules/community/moderation-hub";
import { AuthorizationDeniedError } from "@/shared/errors";

import { ModerationCaseActions } from "./moderation-case-actions";
import { RestoreContentAction } from "./restore-content-action";

const PAGE_SIZE = 10;

function parseView(value: string | undefined): ModerationHubView {
  if (value === "moderados" || value === "historial") return value;
  return "cola";
}

function parseTarget(value: string | undefined): ModerationTargetFilter {
  if (value === "submission" || value === "comment") return value;
  return "all";
}

function parseStatus(value: string | undefined): ModerationQueueStatusFilter {
  if (value === "open" || value === "reviewing") return value;
  return "all";
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Mexico_City",
  }).format(date);
}

function buildModerationHref(params: {
  vista: ModerationHubView;
  buscar?: string;
  tipo?: ModerationTargetFilter;
  estado?: ModerationQueueStatusFilter;
  motivo?: string;
  pagina?: number;
}): string {
  const qs = new URLSearchParams();
  qs.set("vista", params.vista);
  if (params.buscar) qs.set("buscar", params.buscar);
  if (params.tipo && params.tipo !== "all") qs.set("tipo", params.tipo);
  if (params.estado && params.estado !== "all") qs.set("estado", params.estado);
  if (params.motivo && params.motivo !== "all") qs.set("motivo", params.motivo);
  if (params.pagina && params.pagina > 1) qs.set("pagina", String(params.pagina));
  return `/staff/moderacion?${qs.toString()}`;
}

export default async function ModerationPage({
  searchParams,
}: {
  searchParams: Promise<{
    vista?: string;
    buscar?: string;
    tipo?: string;
    estado?: string;
    motivo?: string;
    pagina?: string;
  }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const query = await searchParams;
  const view = parseView(query.vista);
  const targetFilter = parseTarget(query.tipo);
  const statusFilter = parseStatus(query.estado);
  const reasonFilter = query.motivo && query.motivo !== "all" ? query.motivo : undefined;
  const parsedPage = Number.parseInt(query.pagina ?? "1", 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  let data: Awaited<ReturnType<typeof loadModerationHubData>>;
  try {
    data = await loadModerationHubData({
      actorUserId: session.user.id,
      view,
      targetType: targetFilter,
      status: statusFilter,
      reason: reasonFilter,
      search: query.buscar,
      page: currentPage,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      redirect("/dashboard");
    }
    throw error;
  }

  const { kpis, activeView } = data;
  const attentionBanner =
    kpis.highSeverityCount > 0
      ? {
          title: `${kpis.highSeverityCount} reporte${kpis.highSeverityCount === 1 ? "" : "s"} de prioridad alta`,
          body: "Datos personales, acoso o discriminación esperando revisión.",
          cta: "Revisar cola",
          href: buildModerationHref({ vista: "cola", estado: "open" }),
        }
      : kpis.openCount > 0
        ? {
            title: `${kpis.openCount} reporte${kpis.openCount === 1 ? "" : "s"} sin asignar`,
            body: "Toma un caso para revisarlo y registrar una decisión.",
            cta: "Ver abiertos",
            href: buildModerationHref({ vista: "cola", estado: "open" }),
          }
        : null;

  const activeSearchParams: Record<string, string | undefined> = {
    vista: activeView,
    buscar: query.buscar,
    tipo: targetFilter !== "all" ? targetFilter : undefined,
    estado: statusFilter !== "all" ? statusFilter : undefined,
    motivo: reasonFilter,
  };

  return (
    <div className="app-content app-content--wide admin-overview moderation-hub">
      <div className="admin-overview__pinned">
        <header className="admin-overview__header">
          <div className="admin-overview__intro">
            <p className="eyebrow">Seguridad de la comunidad</p>
            <h1>Moderación</h1>
            <p className="lede">
              Revisa reportes de proyectos y comentarios, restaura contenido y consulta
              la bitácora de decisiones.
            </p>
          </div>
          <div className="admin-overview__actions">
            <Link className="button button--secondary" href="/galeria">
              <ExternalLink />
              Ir a galería
            </Link>
          </div>
        </header>

        <section aria-label="Indicadores de moderación" className="admin-overview__kpis">
          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Pendientes</span>
              <span
                aria-hidden="true"
                className={`admin-kpi__icon${kpis.totalPendingCount > 0 ? " admin-kpi__icon--warm" : ""}`}
              >
                <Flag strokeWidth={1.8} />
              </span>
            </div>
            <strong className="admin-kpi__value">{kpis.totalPendingCount}</strong>
            <div className="admin-kpi__footer">
              <small>
                {kpis.openCount} sin asignar · {kpis.reviewingCount} en revisión
              </small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Prioridad alta</span>
              <span
                aria-hidden="true"
                className={`admin-kpi__icon${kpis.highSeverityCount > 0 ? " admin-kpi__icon--warm" : ""}`}
              >
                <ShieldAlert strokeWidth={1.8} />
              </span>
            </div>
            <strong className="admin-kpi__value">{kpis.highSeverityCount}</strong>
            <div className="admin-kpi__footer">
              <small>Datos personales, acoso o discriminación</small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Contenido moderado</span>
              <span aria-hidden="true" className="admin-kpi__icon">
                <EyeOff strokeWidth={1.8} />
              </span>
            </div>
            <strong className="admin-kpi__value">{kpis.moderatedContentCount}</strong>
            <div className="admin-kpi__footer">
              <small>Proyectos y comentarios ocultos o retirados</small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Resueltos (30 d)</span>
              <span aria-hidden="true" className="admin-kpi__icon admin-kpi__icon--good">
                <CheckCircle2 strokeWidth={1.8} />
              </span>
            </div>
            <strong className="admin-kpi__value">{kpis.resolvedLast30DaysCount}</strong>
            <div className="admin-kpi__footer">
              <small>Decisiones registradas en bitácora</small>
            </div>
          </article>
        </section>

        {attentionBanner ? (
          <aside className="staff-attention">
            <span aria-hidden="true" className="staff-attention__icon">
              <Warning />
              <span className="staff-attention__dot" />
            </span>
            <div>
              <strong>{attentionBanner.title}</strong>
              <p>{attentionBanner.body}</p>
            </div>
            <Link className="button button--primary" href={attentionBanner.href}>
              {attentionBanner.cta}
              <ArrowRight />
            </Link>
          </aside>
        ) : null}
      </div>

      <section className="panel mentoring-hub-panel">
        <div className="mentoring-hub__toolbar">
          <nav aria-label="Vistas de moderación" className="admin-summary__tabs mentoring-hub__tabs">
            <Link
              aria-current={activeView === "cola" ? "page" : undefined}
              className={activeView === "cola" ? "is-active" : undefined}
              href={buildModerationHref({ vista: "cola" })}
            >
              <span>Cola pendiente</span>
              <span className="mentoring-hub__tab-count">{kpis.totalPendingCount}</span>
            </Link>
            <Link
              aria-current={activeView === "moderados" ? "page" : undefined}
              className={activeView === "moderados" ? "is-active" : undefined}
              href={buildModerationHref({ vista: "moderados" })}
            >
              <span>Contenido moderado</span>
              <span className="mentoring-hub__tab-count">{kpis.moderatedContentCount}</span>
            </Link>
            <Link
              aria-current={activeView === "historial" ? "page" : undefined}
              className={activeView === "historial" ? "is-active" : undefined}
              href={buildModerationHref({ vista: "historial" })}
            >
              <span>Historial</span>
              <span className="mentoring-hub__tab-count">{data.history.totalCount}</span>
            </Link>
          </nav>

          <FilterBar action="/staff/moderacion" className="mentoring-hub__filters">
            <input name="vista" type="hidden" value={activeView} />
            <FilterSearchInput
              defaultValue={query.buscar}
              placeholder="Buscar proyecto, autor o motivo…"
            />
            <FilterSelect
              aria-label="Filtrar por tipo de contenido"
              defaultValue={targetFilter}
              name="tipo"
              options={[
                { value: "all", label: "Todo el contenido" },
                { value: "submission", label: "Proyectos" },
                { value: "comment", label: "Comentarios" },
              ]}
            />
            {activeView === "cola" ? (
              <>
                <FilterSelect
                  aria-label="Filtrar por estado"
                  defaultValue={statusFilter}
                  name="estado"
                  options={[
                    { value: "all", label: "Todos los estados" },
                    { value: "open", label: "Sin asignar" },
                    { value: "reviewing", label: "En revisión" },
                  ]}
                />
                <FilterSelect
                  aria-label="Filtrar por motivo"
                  defaultValue={reasonFilter ?? "all"}
                  name="motivo"
                  options={[
                    { value: "all", label: "Todos los motivos" },
                    ...Object.entries(REPORT_REASON_LABELS).map(([value, label]) => ({
                      value,
                      label,
                    })),
                  ]}
                />
              </>
            ) : null}
            <FilterSubmitButton>Filtrar</FilterSubmitButton>
          </FilterBar>
        </div>

        {activeView === "cola" ? (
          data.queue.items.length ? (
            <>
              <DataTable
                columns={[
                  { label: "Contenido reportado" },
                  { label: "Motivo" },
                  { label: "Estado" },
                  { label: "Reportado" },
                  {
                    className: "data-table__action",
                    label: <span className="sr-only">Acciones</span>,
                  },
                ]}
              >
                {data.queue.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="moderation-subject-cell">
                        <div className="moderation-subject-cell__head">
                          <span className="moderation-type-tag">
                            {item.targetType === "comment" ? (
                              <>
                                <MessageSquare size={12} /> Comentario
                              </>
                            ) : (
                              "Proyecto"
                            )}
                          </span>
                          <Link
                            className="moderation-subject-cell__title"
                            href={`/galeria/${item.submissionId}`}
                          >
                            {item.projectTitle}
                          </Link>
                          {item.relatedReportCount > 1 ? (
                            <StatusPill tone="warm">
                              {item.relatedReportCount} reportes
                            </StatusPill>
                          ) : null}
                        </div>
                        {item.commentExcerpt ? (
                          <p className="moderation-subject-cell__excerpt">
                            “{item.commentExcerpt}”
                          </p>
                        ) : null}
                        <small>
                          por {item.authorName}
                          {item.cohortName ? ` · ${item.cohortName}` : ""}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="mentoring-status-cell">
                        <StatusPill
                          tone={
                            item.severity === "high"
                              ? "alert"
                              : item.severity === "medium"
                                ? "warm"
                                : "neutral"
                          }
                        >
                          {REPORT_REASON_LABELS[item.reason]}
                        </StatusPill>
                        {item.details ? (
                          <small className="moderation-details-preview">
                            {item.details}
                          </small>
                        ) : (
                          <small>Reportado por {item.reporterName}</small>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="mentoring-status-cell">
                        <StatusPill tone={item.status === "reviewing" ? "warm" : "neutral"}>
                          {item.status === "reviewing" ? "En revisión" : "Abierto"}
                        </StatusPill>
                        {item.assignedToName ? (
                          <small>{item.assignedToName}</small>
                        ) : (
                          <small>Sin asignar</small>
                        )}
                      </div>
                    </td>
                    <td>
                      <time className="mentoring-muted" dateTime={item.createdAt.toISOString()}>
                        {formatDateTime(item.createdAt)}
                      </time>
                    </td>
                    <td className="data-table__action">
                      <ModerationCaseActions
                        authorName={item.authorName}
                        commentExcerpt={item.commentExcerpt}
                        details={item.details}
                        projectTitle={item.projectTitle}
                        reasonLabel={REPORT_REASON_LABELS[item.reason]}
                        relatedReportCount={item.relatedReportCount}
                        reportId={item.id}
                        reporterName={item.reporterName}
                        severity={item.severity}
                        status={item.status}
                        submissionId={item.submissionId}
                        targetType={item.targetType}
                      />
                    </td>
                  </tr>
                ))}
              </DataTable>

              <TablePagination
                basePath="/staff/moderacion"
                page={data.queue.page}
                pageSize={data.queue.pageSize}
                searchParams={activeSearchParams}
                totalCount={data.queue.totalCount}
                totalPages={data.queue.totalPages}
              />
            </>
          ) : (
            <EmptyState
              body="Cuando alguien reporte un proyecto o comentario aparecerá aquí para revisión."
              icon={<ShieldCheck size={28} strokeWidth={1.6} />}
              title="No hay reportes pendientes"
            />
          )
        ) : activeView === "moderados" ? (
          data.moderated.items.length ? (
            <>
              <DataTable
                columns={[
                  { label: "Contenido" },
                  { label: "Estado actual" },
                  { label: "Última decisión" },
                  { label: "Fecha" },
                  {
                    className: "data-table__action",
                    label: <span className="sr-only">Restaurar</span>,
                  },
                ]}
              >
                {data.moderated.items.map((item) => (
                  <tr key={`${item.targetType}:${item.targetId}`}>
                    <td>
                      <div className="moderation-subject-cell">
                        <div className="moderation-subject-cell__head">
                          <span className="moderation-type-tag">
                            {item.targetType === "comment" ? (
                              <>
                                <MessageSquare size={12} /> Comentario
                              </>
                            ) : (
                              "Proyecto"
                            )}
                          </span>
                          <Link
                            className="moderation-subject-cell__title"
                            href={`/galeria/${item.submissionId}`}
                          >
                            {item.projectTitle}
                          </Link>
                        </div>
                        {item.commentExcerpt ? (
                          <p className="moderation-subject-cell__excerpt">
                            “{item.commentExcerpt}”
                          </p>
                        ) : null}
                        <small>
                          por {item.authorName}
                          {item.cohortName ? ` · ${item.cohortName}` : ""}
                        </small>
                      </div>
                    </td>
                    <td>
                      <StatusPill
                        tone={item.moderationStatus === "removed" ? "alert" : "warm"}
                      >
                        {item.moderationStatus === "removed" ? "Eliminado" : "Oculto"}
                      </StatusPill>
                    </td>
                    <td>
                      <div className="mentoring-status-cell">
                        <strong>{item.lastActorName}</strong>
                        <small className="moderation-details-preview">
                          {item.lastActionReason}
                        </small>
                      </div>
                    </td>
                    <td>
                      <time
                        className="mentoring-muted"
                        dateTime={item.lastActionAt.toISOString()}
                      >
                        {formatDateTime(item.lastActionAt)}
                      </time>
                    </td>
                    <td className="data-table__action">
                      <RestoreContentAction
                        commentExcerpt={item.commentExcerpt}
                        projectTitle={item.projectTitle}
                        targetId={item.targetId}
                        targetType={item.targetType}
                      />
                    </td>
                  </tr>
                ))}
              </DataTable>

              <TablePagination
                basePath="/staff/moderacion"
                page={data.moderated.page}
                pageSize={data.moderated.pageSize}
                searchParams={activeSearchParams}
                totalCount={data.moderated.totalCount}
                totalPages={data.moderated.totalPages}
              />
            </>
          ) : (
            <EmptyState
              body="No hay proyectos ni comentarios ocultos o eliminados en este momento."
              icon={<EyeOff size={28} strokeWidth={1.6} />}
              title="Sin contenido moderado"
            />
          )
        ) : data.history.items.length ? (
          <>
            <DataTable
              columns={[
                { label: "Decisión" },
                { label: "Contenido" },
                { label: "Moderador" },
                { label: "Motivo registrado" },
                { label: "Fecha" },
              ]}
            >
              {data.history.items.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <StatusPill
                      tone={
                        entry.action.includes("removed")
                          ? "alert"
                          : entry.action.includes("hidden")
                            ? "warm"
                            : entry.action.includes("restored")
                              ? "good"
                              : "neutral"
                      }
                    >
                      {MODERATION_ACTION_LABELS[entry.action] ?? entry.action}
                    </StatusPill>
                  </td>
                  <td>
                    <div className="moderation-subject-cell">
                      <div className="moderation-subject-cell__head">
                        <span className="moderation-type-tag">
                          {entry.targetType === "comment" ? "Comentario" : "Proyecto"}
                        </span>
                        {entry.submissionId ? (
                          <Link
                            className="moderation-subject-cell__title"
                            href={`/galeria/${entry.submissionId}`}
                          >
                            {entry.projectTitle}
                          </Link>
                        ) : (
                          <strong>{entry.projectTitle}</strong>
                        )}
                      </div>
                      {entry.commentExcerpt ? (
                        <p className="moderation-subject-cell__excerpt">
                          “{entry.commentExcerpt}”
                        </p>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <div className="person-cell">
                      <Avatar color="blue" name={entry.actorName} size="sm" />
                      <span>
                        <strong>{entry.actorName}</strong>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="moderation-history-reason">{entry.reason}</span>
                  </td>
                  <td>
                    <time
                      className="mentoring-muted"
                      dateTime={entry.createdAt.toISOString()}
                    >
                      {formatDateTime(entry.createdAt)}
                    </time>
                  </td>
                </tr>
              ))}
            </DataTable>

            <TablePagination
              basePath="/staff/moderacion"
              page={data.history.page}
              pageSize={data.history.pageSize}
              searchParams={activeSearchParams}
              totalCount={data.history.totalCount}
              totalPages={data.history.totalPages}
            />
          </>
        ) : (
          <EmptyState
            body="Todas las acciones de moderación quedarán registradas aquí automáticamente."
            icon={<History size={28} strokeWidth={1.6} />}
            title="Aún no hay actividad registrada"
          />
        )}
      </section>
    </div>
  );
}
