import { Mail } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/back-link";
import { ProposalSummary } from "@/components/events/proposal-summary";
import { ProposalThread } from "@/components/events/proposal-thread";
import { Avatar, StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_TONES,
  formatEventSlot,
  getEventKind,
  toZonedTime,
} from "@/modules/events/catalog";
import { getProposalForAdmin } from "@/modules/events/service";

import { sendStaffMessageAction } from "../actions";
import { DecisionPanel } from "./decision-panel";

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

export default async function AdminEventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "event:manage");

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const proposal = await getProposalForAdmin(session.user.id, organizationId, id);
  if (!proposal) notFound();
  const kind = getEventKind(proposal.kind)!;

  const dateOptions = proposal.dates.map((date) => {
    const slot = formatEventSlot(date.startsAt, date.endsAt);
    return {
      id: date.id,
      position: date.position,
      date: slot.date,
      time: slot.time,
      selected: date.selected,
      conflicts: (proposal.conflictsByDate.get(date.id) ?? []).map((conflict) => ({
        proposalId: conflict.proposalId,
        title: conflict.title,
        confirmed: conflict.confirmed,
        time: `${toZonedTime(conflict.startsAt)}–${toZonedTime(conflict.endsAt)}`,
      })),
    };
  });

  return (
    <div className="app-content app-content--wide events-page">
      <BackLink href="/admin/encuentros">Encuentros</BackLink>

      <header className="events-detail__header">
        <div>
          <p className="eyebrow">
            {kind.name} · {kind.tagline} · enviada el {dateFormatter.format(proposal.createdAt)}
          </p>
          <h1>{proposal.title}</h1>
        </div>
        <StatusPill tone={EVENT_STATUS_TONES[proposal.status]}>{EVENT_STATUS_LABELS[proposal.status]}</StatusPill>
      </header>

      <div className="events-detail__grid">
        <div className="events-detail__main">
          <section className="panel events-proposer">
            <Avatar color="violet" name={proposal.proposerName} />
            <div className="events-proposer__info">
              <strong>{proposal.proposerName}</strong>
              <a href={`mailto:${proposal.proposerEmail}`}>
                <Mail size={14} /> {proposal.proposerEmail}
              </a>
            </div>
            <small>Aceptó los acuerdos del espacio el {dateFormatter.format(proposal.rulesAcceptedAt)}</small>
          </section>

          <section className="panel">
            <div className="panel__header">
              <div>
                <p className="eyebrow">Revisión</p>
                <h2>Fechas y decisión</h2>
              </div>
            </div>
            {proposal.status === "cancelled" ? (
              <p>La persona canceló esta propuesta; ya no requiere decisión.</p>
            ) : (
              <DecisionPanel dates={dateOptions} proposalId={proposal.id} status={proposal.status} />
            )}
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
        </div>

        <aside className="panel events-detail__thread">
          <div className="panel__header">
            <div>
              <p className="eyebrow">Canal directo</p>
              <h2>Conversación</h2>
            </div>
          </div>
          <ProposalThread
            action={sendStaffMessageAction}
            closedMessage={proposal.status === "cancelled" ? "La propuesta está cancelada." : undefined}
            messages={proposal.messages}
            proposalId={proposal.id}
            viewer="staff"
          />
        </aside>
      </div>
    </div>
  );
}
