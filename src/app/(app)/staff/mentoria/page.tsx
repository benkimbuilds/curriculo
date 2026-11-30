import { Calendar, CheckCircle2, ClipboardCheck, TrendingUp, UserCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CountPill } from "@/components/count-pill";
import { DataTable } from "@/components/data-table";
import {
  FilterBar,
  FilterSearchInput,
  FilterSelect,
  FilterSubmitButton,
} from "@/components/filter-controls";
import { ArrowRight, People, User, Warning } from "@/components/icons";
import { SidebarMentoriaIcon } from "@/components/sidebar-icons";
import { TablePagination } from "@/components/table-pagination";
import { Avatar, EmptyState, ProgressBar, StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import {
  loadMentoringHubData,
  type MenteeAttentionReason,
  type MenteeProgressSignals,
  type MentoringHealthFilter,
  type MentoringHubView,
  type MentoringModeFilter,
} from "@/modules/mentoring/service";
import { AuthorizationDeniedError } from "@/shared/errors";
import { AssignmentQuickActions } from "./assignment-quick-actions";
import { UnmentoredAssignControls, type MentorChoice } from "./direct-mentor-form";

const PAGE_SIZE = 10;

const attentionLabels: Record<MenteeAttentionReason, string> = {
  needs_review: "Revisión pendiente",
  evaluation_failed: "Evaluación fallida",
  overdue_followup: "Seguimiento vencido",
  inactive: "Inactivo (+7 días)",
  no_activity: "Sin actividad",
};

const healthOptions = [
  { value: "attention", label: "Requiere atención" },
  { value: "review", label: "Con revisión pendiente" },
  { value: "ok", label: "Al día" },
];

const modeOptions = [
  { value: "self_paced", label: "Autodidacta" },
  { value: "facilitated", label: "Cohorte" },
];

function parseView(value: string | undefined): MentoringHubView | undefined {
  if (
    value === "mis-mentees" ||
    value === "sin-mentor" ||
    value === "asignaciones" ||
    value === "carga"
  ) {
    return value;
  }
  return undefined;
}

function parseHealth(value: string | undefined): MentoringHealthFilter {
  if (value === "attention" || value === "review" || value === "ok") return value;
  return "all";
}

function parseMode(value: string | undefined): MentoringModeFilter {
  if (value === "self_paced" || value === "facilitated") return value;
  return "all";
}

function formatShortDate(date: Date | null): string {
  if (!date) return "Sin registro";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(date);
}

function buildTabHref(view: MentoringHubView): string {
  return `/staff/mentoria?vista=${view}`;
}

function renderStatusCell(signals: MenteeProgressSignals) {
  const primaryReason = signals.attentionReasons[0];
  return (
    <div className="mentoring-status-cell">
      <StatusPill tone={signals.needsAttention ? "warm" : "good"}>
        {primaryReason ? attentionLabels[primaryReason] : "Activo"}
      </StatusPill>
      <small>
        {signals.pendingReviewCount > 0
          ? `${signals.pendingReviewCount} entrega${signals.pendingReviewCount === 1 ? "" : "s"} por revisar`
          : signals.lastActivityAt
            ? `Últ. act. ${formatShortDate(signals.lastActivityAt)}`
            : "Aún sin actividad"}
      </small>
    </div>
  );
}

function renderFollowUpCell(signals: MenteeProgressSignals) {
  if (signals.nextFollowUpAt) {
    return (
      <div className={`mentoring-followup-cell${signals.overdueFollowUp ? " is-overdue" : ""}`}>
        <strong>
          <Calendar aria-hidden="true" size={12} />
          {formatShortDate(signals.nextFollowUpAt)}
        </strong>
        <small>
          {signals.overdueFollowUp
            ? "Seguimiento vencido"
            : `${signals.openFollowUpCount} nota${signals.openFollowUpCount === 1 ? "" : "s"} abierta${signals.openFollowUpCount === 1 ? "" : "s"}`}
        </small>
      </div>
    );
  }
  if (signals.openFollowUpCount > 0) {
    return (
      <div className="mentoring-followup-cell">
        <span>
          {signals.openFollowUpCount} nota{signals.openFollowUpCount === 1 ? "" : "s"}
        </span>
        <small>Sin fecha límite</small>
      </div>
    );
  }
  return <small className="mentoring-muted">Sin pendientes</small>;
}

export default async function MentoringPage({
  searchParams,
}: {
  searchParams: Promise<{
    vista?: string;
    buscar?: string;
    estado?: string;
    modalidad?: string;
    mentor?: string;
    pagina?: string;
  }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const [organizationId, query] = await Promise.all([
    resolveDefaultOrganizationId(),
    searchParams,
  ]);
  const parsedPage = Number.parseInt(query.pagina ?? "1", 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  let data: Awaited<ReturnType<typeof loadMentoringHubData>>;
  try {
    data = await loadMentoringHubData({
      organizationId,
      actorUserId: session.user.id,
      view: parseView(query.vista),
      search: query.buscar,
      health: parseHealth(query.estado),
      mode: parseMode(query.modalidad),
      mentorId: query.mentor,
      page: currentPage,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      redirect("/dashboard");
    }
    throw error;
  }

  const mentorChoices: MentorChoice[] = data.workloads.map((mentor) => ({
    id: mentor.id,
    name: mentor.name,
    email: mentor.email,
    activeMentees: mentor.activeMentees,
  }));

  const { kpis, canManageAll, isInstructor, activeView } = data;
  const primaryTotal = canManageAll ? kpis.allAssignmentsCount : kpis.myMenteesCount;
  const primaryActive = canManageAll ? kpis.allActiveCount : kpis.myActiveCount;
  const primaryActivePercent = primaryTotal ? Math.round((primaryActive / primaryTotal) * 100) : 0;
  const primaryAttention = canManageAll ? kpis.allAttentionCount : kpis.myAttentionCount;
  const primaryPendingReviews = canManageAll
    ? kpis.allPendingReviewCount
    : kpis.myPendingReviewCount;
  const primarySelfPaced = canManageAll ? kpis.allSelfPacedCount : kpis.mySelfPacedCount;
  const primaryCohort = canManageAll ? kpis.allCohortCount : kpis.myCohortCount;

  const maxWorkload = Math.max(
    1,
    ...data.workloads.map((mentor) => mentor.activeMentees),
  );

  // Pick the highest-priority actionable alert for the banner.
  const attentionBanner =
    primaryPendingReviews > 0
      ? {
          title: `${primaryPendingReviews} entrega${primaryPendingReviews === 1 ? "" : "s"} por revisar`,
          body: "Proyectos enviados por tus mentees.",
          cta: "Revisar",
          href: `/staff/mentoria?vista=${canManageAll && kpis.myPendingReviewCount === 0 ? "asignaciones" : "mis-mentees"}&estado=review`,
        }
      : primaryAttention > 0
        ? {
            title: `${primaryAttention} mentee${primaryAttention === 1 ? "" : "s"} necesita${primaryAttention === 1 ? "" : "n"} seguimiento`,
            body: "Inactivos más de 7 días o con seguimiento vencido.",
            cta: "Ver casos",
            href: `/staff/mentoria?vista=${canManageAll && kpis.myAttentionCount === 0 ? "asignaciones" : "mis-mentees"}&estado=attention`,
          }
        : kpis.unmentoredCount > 0
          ? {
              title: `${kpis.unmentoredCount} autodidacta${kpis.unmentoredCount === 1 ? "" : "s"} sin mentor`,
              body: "Asigna a alguien para que reciban guía.",
              cta: "Asignar",
              href: "/staff/mentoria?vista=sin-mentor",
            }
          : null;

  const tabs: Array<{ id: MentoringHubView; label: string; count: number }> = [
    { id: "mis-mentees", label: "Mis mentees", count: kpis.myMenteesCount },
    { id: "sin-mentor", label: "Sin mentor", count: kpis.unmentoredCount },
    ...(canManageAll
      ? [
          {
            id: "asignaciones" as const,
            label: "Todas las asignaciones",
            count: kpis.allAssignmentsCount,
          },
          {
            id: "carga" as const,
            label: "Carga de mentores",
            count: kpis.availableMentorsCount,
          },
        ]
      : []),
  ];

  return (
    <div className="app-content app-content--wide admin-overview mentoring-overview">
      <div className="admin-overview__pinned">
        <header className="admin-overview__header">
          <div className="admin-overview__intro">
            <p className="eyebrow">{canManageAll ? "Coordinación y mentoría" : "Mentoría"}</p>
            <div className="user-directory__title-row">
              <h1>Mentoría</h1>
              <CountPill>
                <SidebarMentoriaIcon />
                <span>
                  {primaryTotal} {primaryTotal === 1 ? "activo" : "activos"}
                </span>
              </CountPill>
            </div>
            <p className="lede">
              {canManageAll
                ? "Seguimiento individual, revisiones y balance de carga entre mentores."
                : "Acompañamiento individual, revisiones de proyectos y notas de seguimiento."}
            </p>
          </div>
          <div className="admin-overview__actions">
            <Link className="button button--secondary" href="/staff">
              <People />
              Cohortes
            </Link>
            {kpis.unmentoredCount > 0 && activeView !== "sin-mentor" ? (
              <Link className="button button--primary" href="/staff/mentoria?vista=sin-mentor">
                <UserPlus strokeWidth={2} />
                Sin mentor ({kpis.unmentoredCount})
              </Link>
            ) : null}
          </div>
        </header>

        <section aria-label="Indicadores de mentoría" className="admin-overview__kpis">
          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">
                {canManageAll ? "Asignaciones activas" : "Mis mentees"}
              </span>
              <span aria-hidden="true" className="admin-kpi__icon">
                <UserCheck strokeWidth={1.8} />
              </span>
            </div>
            <strong className="admin-kpi__value">{primaryTotal}</strong>
            <div className="admin-kpi__footer">
              <small>
                {primaryTotal
                  ? `${primarySelfPaced} autodidacta · ${primaryCohort} cohorte`
                  : "Sin asignaciones activas"}
              </small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Activos esta semana</span>
              <span aria-hidden="true" className="admin-kpi__icon admin-kpi__icon--good">
                <TrendingUp strokeWidth={1.8} />
              </span>
            </div>
            <div className="admin-kpi__value-row">
              <strong className="admin-kpi__value">{primaryActivePercent}%</strong>
              <span className="admin-kpi__meta">
                {primaryActive} {primaryActive === 1 ? "persona" : "personas"}
              </span>
            </div>
            <div className="admin-kpi__footer">
              <div aria-hidden="true" className="admin-kpi__bar">
                <span style={{ width: `${primaryActivePercent}%` }} />
              </div>
              <small>Actividad en los últimos 7 días</small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Requieren atención</span>
              <span
                aria-hidden="true"
                className={`admin-kpi__icon${primaryAttention > 0 ? " admin-kpi__icon--warm" : ""}`}
              >
                <Warning />
              </span>
            </div>
            <div className="admin-kpi__value-row">
              <strong className="admin-kpi__value">{primaryAttention}</strong>
              {primaryPendingReviews > 0 ? (
                <span className="admin-kpi__meta">
                  {primaryPendingReviews} por revisar
                </span>
              ) : null}
            </div>
            <div className="admin-kpi__footer">
              <small>Inactividad, revisiones o seguimientos</small>
            </div>
          </article>

          <article className="admin-kpi">
            <div className="admin-kpi__top">
              <span className="admin-kpi__label">Sin mentor</span>
              <span
                aria-hidden="true"
                className={`admin-kpi__icon${kpis.unmentoredCount > 0 ? " admin-kpi__icon--warm" : ""}`}
              >
                <Users strokeWidth={1.8} />
              </span>
            </div>
            <div className="admin-kpi__value-row">
              <strong className="admin-kpi__value">{kpis.unmentoredCount}</strong>
              <span className="admin-kpi__meta">
                {kpis.availableMentorsCount} mentor{kpis.availableMentorsCount === 1 ? "" : "es"}
              </span>
            </div>
            <div className="admin-kpi__footer">
              <small>Autodidactas pendientes de guía</small>
            </div>
          </article>
        </section>
      </div>

      <div className="admin-overview__scroll">
        {attentionBanner ? (
          <aside className="staff-attention">
            <span aria-hidden="true" className="staff-attention__icon">
              {primaryPendingReviews > 0 ? (
                <ClipboardCheck size={17} strokeWidth={1.8} />
              ) : attentionBanner.href.includes("sin-mentor") ? (
                <Users size={17} strokeWidth={1.8} />
              ) : (
                <Warning />
              )}
              <span className="staff-attention__dot" />
            </span>
            <div>
              <strong>{attentionBanner.title}</strong>
              <p>{attentionBanner.body}</p>
            </div>
            <Link className="button button--ghost" href={attentionBanner.href}>
              {attentionBanner.cta}
            </Link>
          </aside>
        ) : null}

        <section className="panel mentoring-hub-panel">
          <div className="mentoring-hub__bar">
            <nav aria-label="Vistas de mentoría" className="admin-summary__tabs mentoring-hub__tabs">
              {tabs.map((tab) => (
                <Link
                  aria-current={activeView === tab.id ? "page" : undefined}
                  className={activeView === tab.id ? "is-active" : undefined}
                  href={buildTabHref(tab.id)}
                  key={tab.id}
                >
                  <span>{tab.label}</span>
                  <span className="mentoring-hub__tab-count">{tab.count}</span>
                </Link>
              ))}
            </nav>

            {activeView === "mis-mentees" ? (
              <FilterBar className="mentoring-hub__filters">
                <input name="vista" type="hidden" value="mis-mentees" />
                <FilterSearchInput
                  defaultValue={query.buscar}
                  label="Buscar mentee"
                  name="buscar"
                  placeholder="Buscar por nombre o correo…"
                />
                <FilterSelect
                  defaultValue={query.estado ?? ""}
                  label="Filtrar por estado"
                  name="estado"
                  options={healthOptions}
                  placeholder="Todos los estados"
                />
                <FilterSelect
                  defaultValue={query.modalidad ?? ""}
                  label="Filtrar por origen"
                  name="modalidad"
                  options={modeOptions}
                  placeholder="Todos los orígenes"
                />
                <FilterSubmitButton>Filtrar</FilterSubmitButton>
              </FilterBar>
            ) : null}

            {activeView === "sin-mentor" ? (
              <FilterBar className="mentoring-hub__filters">
                <input name="vista" type="hidden" value="sin-mentor" />
                <FilterSearchInput
                  defaultValue={query.buscar}
                  label="Buscar estudiante sin mentor"
                  name="buscar"
                  placeholder="Buscar por nombre o correo…"
                />
                <FilterSubmitButton>Filtrar</FilterSubmitButton>
              </FilterBar>
            ) : null}

            {activeView === "asignaciones" ? (
              <FilterBar className="mentoring-hub__filters">
                <input name="vista" type="hidden" value="asignaciones" />
                <FilterSearchInput
                  defaultValue={query.buscar}
                  label="Buscar estudiante o mentor"
                  name="buscar"
                  placeholder="Buscar estudiante, mentor o cohorte…"
                />
                <FilterSelect
                  defaultValue={query.mentor ?? ""}
                  label="Filtrar por mentor"
                  name="mentor"
                  options={data.workloads.map((mentor) => ({
                    value: mentor.id,
                    label: `${mentor.name} (${mentor.activeMentees})`,
                  }))}
                  placeholder="Todos los mentores"
                />
                <FilterSelect
                  defaultValue={query.estado ?? ""}
                  label="Filtrar por estado"
                  name="estado"
                  options={healthOptions}
                  placeholder="Todos los estados"
                />
                <FilterSelect
                  defaultValue={query.modalidad ?? ""}
                  label="Filtrar por origen"
                  name="modalidad"
                  options={modeOptions}
                  placeholder="Todos los orígenes"
                />
                <FilterSubmitButton>Filtrar</FilterSubmitButton>
              </FilterBar>
            ) : null}
          </div>

          {activeView === "mis-mentees" ? (
            data.myMentees.items.length ? (
              <>
                <DataTable
                  className="mentoring-directory__table"
                  columns={[
                    { label: "Estudiante" },
                    { label: "Origen" },
                    { label: "Avance" },
                    { label: "Estado" },
                    { label: "Seguimiento" },
                    { className: "data-table__action", label: <span className="sr-only">Acciones</span> },
                  ]}
                >
                  {data.myMentees.items.map((item) => (
                    <tr key={item.assignmentId}>
                      <td>
                        <Link
                          className="user-directory__person"
                          href={`/staff/mentoria/estudiantes/${item.studentId}`}
                        >
                          <Avatar
                            color={item.signals.needsAttention ? "clay" : "green"}
                            name={item.studentName}
                            size="sm"
                          />
                          <span>
                            <strong>{item.studentName}</strong>
                            <small>{item.studentEmail}</small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        {item.cohortId && item.cohortName ? (
                          <Link className="mentoring-origin-link" href={`/staff/cohortes/${item.cohortId}`}>
                            <StatusPill tone="neutral">{item.cohortName}</StatusPill>
                          </Link>
                        ) : (
                          <StatusPill tone="neutral">Autodidacta</StatusPill>
                        )}
                      </td>
                      <td>
                        <div className="mentoring-progress-cell">
                          <ProgressBar
                            label={`Sem. ${item.signals.currentWeekNumber} · ${item.signals.percent}%`}
                            value={item.signals.percent}
                          />
                          <small>
                            {item.signals.completedLessons}/{item.signals.totalLessons} lecciones
                          </small>
                        </div>
                      </td>
                      <td>{renderStatusCell(item.signals)}</td>
                      <td>{renderFollowUpCell(item.signals)}</td>
                      <td className="data-table__action">
                        <span className="user-directory__quick-actions">
                          <AssignmentQuickActions
                            assignmentId={item.assignmentId}
                            cohortName={item.cohortName}
                            currentMentorId={item.mentorId}
                            mentors={mentorChoices}
                            mode={item.mode}
                            studentEmail={item.studentEmail}
                            studentName={item.studentName}
                          />
                          <Link
                            aria-label={`Abrir seguimiento de ${item.studentName}`}
                            className="data-table__row-link"
                            href={`/staff/mentoria/estudiantes/${item.studentId}`}
                          >
                            <ArrowRight />
                          </Link>
                        </span>
                      </td>
                    </tr>
                  ))}
                </DataTable>
                <TablePagination
                  basePath="/staff/mentoria"
                  page={data.myMentees.page}
                  pageSize={data.myMentees.pageSize}
                  searchParams={{
                    vista: "mis-mentees",
                    buscar: query.buscar,
                    estado: query.estado,
                    modalidad: query.modalidad,
                  }}
                  totalCount={data.myMentees.totalCount}
                  totalPages={data.myMentees.totalPages}
                />
              </>
            ) : (
              <EmptyState
                action={kpis.unmentoredCount > 0 ? "Ver estudiantes sin mentor" : undefined}
                body={
                  query.buscar || query.estado || query.modalidad
                    ? "Ningún mentee coincide con los filtros activos."
                    : "Los estudiantes que acompañes de forma directa aparecerán aquí con su avance, entregas y notas."
                }
                href={kpis.unmentoredCount > 0 ? "/staff/mentoria?vista=sin-mentor" : undefined}
                icon={<User />}
                title={
                  query.buscar || query.estado || query.modalidad
                    ? "Sin resultados en este filtro"
                    : "Aún no tienes mentees asignados"
                }
              />
            )
          ) : null}

          {activeView === "sin-mentor" ? (
            data.unmentored.items.length ? (
              <>
                <DataTable
                  className="mentoring-directory__table mentoring-directory__table--unmentored"
                  columns={[
                    { label: "Estudiante" },
                    { label: "Avance actual" },
                    { label: "Inscripción" },
                    { className: "data-table__action", label: <span className="sr-only">Asignar</span> },
                  ]}
                >
                  {data.unmentored.items.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <div className="user-directory__person">
                          <Avatar color="yellow" name={student.name} size="sm" />
                          <span>
                            <strong>{student.name}</strong>
                            <small>{student.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="mentoring-progress-cell">
                          <ProgressBar value={student.signals.percent} />
                          <small className="mentoring-progress-meta">
                            <span>
                              Sem. {student.signals.currentWeekNumber} · {student.signals.percent}%
                            </span>
                            <span>
                              {student.signals.lastActivityAt
                                ? `Últ. act. ${formatShortDate(student.signals.lastActivityAt)}`
                                : "Sin actividad aún"}
                            </span>
                          </small>
                        </div>
                      </td>
                      <td>
                        <time dateTime={student.enrolledAt.toISOString()}>
                          {formatShortDate(student.enrolledAt)}
                        </time>
                      </td>
                      <td className="data-table__action">
                        <UnmentoredAssignControls
                          canClaimSelf={isInstructor}
                          mentors={mentorChoices}
                          studentEmail={student.email}
                          studentId={student.id}
                          studentName={student.name}
                        />
                      </td>
                    </tr>
                  ))}
                </DataTable>
                <TablePagination
                  basePath="/staff/mentoria"
                  page={data.unmentored.page}
                  pageSize={data.unmentored.pageSize}
                  searchParams={{ vista: "sin-mentor", buscar: query.buscar }}
                  totalCount={data.unmentored.totalCount}
                  totalPages={data.unmentored.totalPages}
                />
              </>
            ) : (
              <EmptyState
                body={
                  query.buscar
                    ? "No encontramos estudiantes sin mentor que coincidan con tu búsqueda."
                    : "Todos los estudiantes autodidactas verificados ya cuentan con acompañamiento."
                }
                icon={<CheckCircle2 size={28} strokeWidth={1.6} />}
                title={query.buscar ? "Sin coincidencias" : "Todos tienen mentor"}
              />
            )
          ) : null}

          {activeView === "asignaciones" && canManageAll ? (
            data.allAssignments.items.length ? (
              <>
                <DataTable
                  className="mentoring-directory__table"
                  columns={[
                    { label: "Estudiante" },
                    { label: "Mentor" },
                    { label: "Origen" },
                    { label: "Avance" },
                    { label: "Estado" },
                    { className: "data-table__action", label: <span className="sr-only">Acciones</span> },
                  ]}
                >
                  {data.allAssignments.items.map((item) => (
                    <tr key={item.assignmentId}>
                      <td>
                        <Link
                          className="user-directory__person"
                          href={`/staff/mentoria/estudiantes/${item.studentId}`}
                        >
                          <Avatar
                            color={item.signals.needsAttention ? "clay" : "green"}
                            name={item.studentName}
                            size="sm"
                          />
                          <span>
                            <strong>{item.studentName}</strong>
                            <small>{item.studentEmail}</small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <div className="mentoring-mentor-cell">
                          <strong>{item.mentorName}</strong>
                          <small>Desde {formatShortDate(item.assignedAt)}</small>
                        </div>
                      </td>
                      <td>
                        {item.cohortId && item.cohortName ? (
                          <Link className="mentoring-origin-link" href={`/staff/cohortes/${item.cohortId}`}>
                            <StatusPill tone="neutral">{item.cohortName}</StatusPill>
                          </Link>
                        ) : (
                          <StatusPill tone="neutral">Autodidacta</StatusPill>
                        )}
                      </td>
                      <td>
                        <div className="mentoring-progress-cell">
                          <ProgressBar
                            label={`Sem. ${item.signals.currentWeekNumber} · ${item.signals.percent}%`}
                            value={item.signals.percent}
                          />
                        </div>
                      </td>
                      <td>{renderStatusCell(item.signals)}</td>
                      <td className="data-table__action">
                        <span className="user-directory__quick-actions">
                          <AssignmentQuickActions
                            assignmentId={item.assignmentId}
                            cohortName={item.cohortName}
                            currentMentorId={item.mentorId}
                            mentors={mentorChoices}
                            mode={item.mode}
                            studentEmail={item.studentEmail}
                            studentName={item.studentName}
                          />
                          <Link
                            aria-label={`Abrir seguimiento de ${item.studentName}`}
                            className="data-table__row-link"
                            href={`/staff/mentoria/estudiantes/${item.studentId}`}
                          >
                            <ArrowRight />
                          </Link>
                        </span>
                      </td>
                    </tr>
                  ))}
                </DataTable>
                <TablePagination
                  basePath="/staff/mentoria"
                  page={data.allAssignments.page}
                  pageSize={data.allAssignments.pageSize}
                  searchParams={{
                    vista: "asignaciones",
                    buscar: query.buscar,
                    mentor: query.mentor,
                    estado: query.estado,
                    modalidad: query.modalidad,
                  }}
                  totalCount={data.allAssignments.totalCount}
                  totalPages={data.allAssignments.totalPages}
                />
              </>
            ) : (
              <EmptyState
                body="No hay asignaciones activas que coincidan con estos filtros."
                icon={<People />}
                title="Sin asignaciones en este filtro"
              />
            )
          ) : null}

          {activeView === "carga" && canManageAll ? (
            data.workloads.length ? (
              <div className="staff-cohort-list mentoring-workload-list">
                {data.workloads.map((mentor) => {
                  const loadPercent = Math.round((mentor.activeMentees / maxWorkload) * 100);
                  return (
                    <Link
                      className="staff-cohort-card"
                      href={`/staff/mentoria?vista=asignaciones&mentor=${mentor.id}`}
                      key={mentor.id}
                    >
                      <div className="staff-cohort-card__top">
                        <div className="mentoring-workload-card__identity">
                          <Avatar
                            color={mentor.needingAttention > 0 ? "yellow" : "green"}
                            name={mentor.name}
                            size="sm"
                          />
                          <div>
                            <h3>{mentor.name}</h3>
                            <p className="staff-cohort-card__dates">{mentor.email}</p>
                          </div>
                        </div>
                        <StatusPill tone={mentor.activeMentees === 0 ? "good" : "neutral"}>
                          {mentor.activeMentees === 0
                            ? "Disponible"
                            : `${mentor.activeMentees} activo${mentor.activeMentees === 1 ? "" : "s"}`}
                        </StatusPill>
                      </div>

                      <dl className="staff-cohort-card__stats">
                        <div>
                          <dt>Mentees</dt>
                          <dd>{mentor.activeMentees}</dd>
                        </div>
                        <div>
                          <dt>Atención</dt>
                          <dd className={mentor.needingAttention ? "is-attention" : undefined}>
                            {mentor.needingAttention}
                          </dd>
                        </div>
                        <div>
                          <dt>Por revisar</dt>
                          <dd className={mentor.pendingReviews ? "is-attention" : undefined}>
                            {mentor.pendingReviews}
                          </dd>
                        </div>
                        <div>
                          <dt>Cohortes</dt>
                          <dd>{mentor.staffedCohorts}</dd>
                        </div>
                      </dl>

                      <div className="staff-cohort-card__footer">
                        <div className="staff-cohort-card__progress">
                          <ProgressBar
                            label={`${mentor.selfPacedMentees} autodidacta · ${mentor.cohortMentees} cohorte`}
                            value={loadPercent}
                          />
                        </div>
                        <span className="staff-cohort-card__cta">
                          Ver asignaciones
                          <ArrowRight />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                action="Ir a usuarios"
                body="Asigna el rol de Mentor a una cuenta verificada desde Usuarios para que aparezca aquí."
                href="/admin/usuarios"
                icon={<People />}
                title="No hay mentores disponibles"
              />
            )
          ) : null}
        </section>
      </div>
    </div>
  );
}
