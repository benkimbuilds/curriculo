import { CalendarCheck2, CheckCircle2 } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/back-link";
import { ProposalSummary } from "@/components/events/proposal-summary";
import { ProposalThread } from "@/components/events/proposal-thread";
import { StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_TONES,
  canProposerEdit,
  formatEventSlot,
  getEventKind,
  toZonedDateKey,
  toZonedTime,
  type EventStatus,
} from "@/modules/events/catalog";
import { getProposalForProposer } from "@/modules/events/service";

import { sendProposerMessageAction } from "../actions";
import { CancelProposalButton, RescheduleForm } from "./proposer-controls";

const STATUS_COPY: Record<EventStatus, string> = {
  submitted: "El equipo de Iquiti está revisando tu propuesta y la disponibilidad del espacio. Te avisaremos por correo.",
  changes_requested:
    "El equipo te pidió ajustes. Lee la conversación y, si hace falta, propón nuevas fechas: tu propuesta volverá a revisión.",
  approved: "¡Listo! Tu encuentro está confirmado. Ya puedes difundirlo respetando los acuerdos del espacio.",
  rejected: "Esta vez no fue posible aprobarlo. Revisa el comentario del equipo; puedes proponer otro encuentro cuando quieras.",
  cancelled: "Cancelaste esta propuesta.",
};

export default async function ProposerEventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviada?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const proposal = await getProposalForProposer(session.user.id, id);
  if (!proposal) notFound();
  const kind = getEventKind(proposal.kind)!;
  const selected = proposal.dates.find((date) => date.selected);
  const editable = canProposerEdit(proposal.status);
  const confirmedSlot = selected ? formatEventSlot(selected.startsAt, selected.endsAt) : null;

  return (
    <div className="app-content app-content--wide events-page">
      <BackLink href="/galeria/encuentros">Mis propuestas</BackLink>

      {query.enviada ? (
        <p className="form-success events-page__sent" role="status">
          <CheckCircle2 /> Recibimos tu propuesta. Te escribiremos por aquí y por correo.
        </p>
      ) : null}

      <header className="events-detail__header">
        <div>
          <p className="eyebrow">
            {kind.name} · {kind.tagline}
          </p>
          <h1>{proposal.title}</h1>
        </div>
        <StatusPill tone={EVENT_STATUS_TONES[proposal.status]}>{EVENT_STATUS_LABELS[proposal.status]}</StatusPill>
      </header>

      <p className={`events-detail__status events-detail__status--${proposal.status}`}>
        {STATUS_COPY[proposal.status]}
      </p>

      <div className="events-detail__grid">
        <div className="events-detail__main">
          {confirmedSlot ? (
            <section className="panel event-confirmed">
              <CalendarCheck2 aria-hidden />
              <div>
                <p className="eyebrow">Fecha confirmada</p>
                <strong>{confirmedSlot.date}</strong>
                <span>
                  {confirmedSlot.time} · {proposal.branchName}
                </span>
              </div>
            </section>
          ) : null}

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">Calendario</p>
                <h2>Fechas propuestas</h2>
              </div>
            </div>
            <ol className="proposal-dates">
              {proposal.dates.map((date) => {
                const slot = formatEventSlot(date.startsAt, date.endsAt);
                return (
                  <li className={date.selected ? "is-selected" : ""} key={date.id}>
                    <span className="proposal-dates__badge">{date.position}</span>
                    <span>
                      <strong>{slot.date}</strong>
                      <small>{slot.time}</small>
                    </span>
                    {date.selected ? <StatusPill tone="good">Confirmada</StatusPill> : null}
                  </li>
                );
              })}
            </ol>
            {editable ? (
              <div className="proposal-dates__edit">
                <RescheduleForm
                  defaultOpen={false}
                  initialSlots={proposal.dates.map((date) => ({
                    date: toZonedDateKey(date.startsAt),
                    start: toZonedTime(date.startsAt),
                    end: toZonedTime(date.endsAt),
                  }))}
                  kindName={kind.name}
                  leadDays={kind.leadDays}
                  maxHours={kind.maxHours}
                  proposalId={proposal.id}
                  todayKey={toZonedDateKey(new Date())}
                />
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">Propuesta</p>
                <h2>Detalles</h2>
              </div>
            </div>
            <ProposalSummary proposal={proposal} />
          </section>

          {proposal.status !== "cancelled" && proposal.status !== "rejected" ? (
            <CancelProposalButton proposalId={proposal.id} />
          ) : null}
        </div>

        <aside className="panel events-detail__thread">
          <div className="panel__header">
            <div>
              <p className="eyebrow">Canal directo</p>
              <h2>Conversación con el equipo</h2>
            </div>
          </div>
          <ProposalThread
            action={sendProposerMessageAction}
            closedMessage={proposal.status === "cancelled" ? "La propuesta está cancelada." : undefined}
            messages={proposal.messages}
            proposalId={proposal.id}
            viewer="proposer"
          />
        </aside>
      </div>
    </div>
  );
}
