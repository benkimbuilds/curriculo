import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminMonthCalendar } from "@/components/events/admin-month-calendar";
import { StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_TONES,
  formatEventSlot,
  toZonedDateKey,
  zonedDateTimeToUtc,
} from "@/modules/events/catalog";
import {
  countPendingProposals,
  kindName,
  listCalendarSlots,
  listProposalsForAdmin,
  type AdminProposalFilter,
} from "@/modules/events/service";

const FILTERS: { key: AdminProposalFilter; label: string }[] = [
  { key: "pendientes", label: "Por revisar" },
  { key: "ajustes", label: "Esperando ajustes" },
  { key: "aprobados", label: "Aprobados" },
  { key: "cerrados", label: "Cerrados" },
  { key: "todos", label: "Todos" },
];

const activityFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Mexico_City",
});

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; mes?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "event:manage");

  const query = await searchParams;
  const filter = FILTERS.find((option) => option.key === query.estado)?.key ?? "pendientes";
  const todayKey = toZonedDateKey(new Date());
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(query.mes ?? "") ? query.mes! : todayKey.slice(0, 7);
  const [year, monthIndex] = month.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(year!, monthIndex!, 1)).toISOString().slice(0, 10);

  const [proposals, counts, slots] = await Promise.all([
    listProposalsForAdmin(session.user.id, organizationId, filter),
    countPendingProposals(organizationId),
    listCalendarSlots(
      session.user.id,
      organizationId,
      zonedDateTimeToUtc(`${month}-01`, "00:00"),
      zonedDateTimeToUtc(nextMonth, "00:00"),
    ),
  ]);

  const hrefFor = (params: { estado?: string; mes?: string }) => {
    const search = new URLSearchParams();
    const estado = params.estado ?? filter;
    const mes = params.mes ?? month;
    if (estado !== "pendientes") search.set("estado", estado);
    if (mes !== todayKey.slice(0, 7)) search.set("mes", mes);
    const value = search.toString();
    return value ? `/admin/encuentros?${value}` : "/admin/encuentros";
  };

  return (
    <div className="app-content app-content--wide events-admin">
      <header className="admin-overview__header">
        <div className="admin-overview__intro">
          <p className="eyebrow">Administración · Comunidad</p>
          <h1>Encuentros</h1>
        </div>
      </header>

      <div className="events-admin__scroll">
        <dl className="events-admin__stats">
        <div>
          <dt>Por revisar</dt>
          <dd>{counts.submitted}</dd>
        </div>
        <div>
          <dt>Esperando ajustes</dt>
          <dd>{counts.changesRequested}</dd>
        </div>
        <div>
          <dt>Aprobados</dt>
          <dd>{counts.approved}</dd>
        </div>
      </dl>

      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="eyebrow">Agenda</p>
            <h2>Calendario de encuentros</h2>
          </div>
        </div>
        <AdminMonthCalendar
          hrefForMonth={(value) => hrefFor({ mes: value })}
          month={month}
          slots={slots}
          todayKey={todayKey}
        />
      </section>

      <section className="panel">
        <div className="panel__header">
          <div>
            <p className="eyebrow">Propuestas</p>
            <h2>Bandeja</h2>
          </div>
        </div>
        <nav aria-label="Filtrar propuestas" className="community-tabs community-tabs--compact">
          {FILTERS.map((option) => (
            <Link
              aria-current={option.key === filter ? "page" : undefined}
              className={`community-tabs__tab${option.key === filter ? " is-active" : ""}`}
              href={hrefFor({ estado: option.key })}
              key={option.key}
            >
              {option.label}
            </Link>
          ))}
        </nav>

        {proposals.length === 0 ? (
          <p className="admin-summary__chart-empty">No hay propuestas en esta vista.</p>
        ) : (
          <ul className="proposal-list proposal-list--admin">
            {proposals.map((proposal) => {
              const shown = proposal.selectedDate ?? proposal.dates[0];
              const slot = shown ? formatEventSlot(shown.startsAt, shown.endsAt) : null;
              return (
                <li key={proposal.id}>
                  <Link className="proposal-list__item" href={`/admin/encuentros/${proposal.id}`}>
                    <span className="proposal-list__body">
                      <small>
                        {kindName(proposal.kind)} · {proposal.expectedAttendees} personas · {proposal.proposerName}
                      </small>
                      <strong>{proposal.title}</strong>
                      {slot ? (
                        <span>
                          {proposal.selectedDate ? "Confirmado: " : `${proposal.dates.length} opción(es), 1ª: `}
                          {slot.date} · {slot.time}
                        </span>
                      ) : null}
                    </span>
                    <span className="proposal-list__side">
                      {proposal.awaitingStaffReply ? (
                        <span className="proposal-list__reply">
                          <MessageCircle size={14} /> Mensaje sin responder
                        </span>
                      ) : null}
                      <StatusPill tone={EVENT_STATUS_TONES[proposal.status]}>
                        {EVENT_STATUS_LABELS[proposal.status]}
                      </StatusPill>
                      <small>{activityFormatter.format(proposal.lastActivityAt)}</small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
