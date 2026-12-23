import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CommunityTabs } from "@/components/events/community-tabs";
import { StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import {
  EVENT_KINDS,
  EVENT_RULES,
  EVENT_STATUS_LABELS,
  EVENT_STATUS_TONES,
  formatEventSlot,
} from "@/modules/events/catalog";
import { kindName, listProposalsForProposer } from "@/modules/events/service";

export default async function EventsLandingPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const proposals = await listProposalsForProposer(session.user.id);

  return (
    <div className="app-content app-content--wide events-page">
      <CommunityTabs active="encuentros" />

      <header className="events-intro">
        <div>
          <p className="eyebrow">Activa Iquiti</p>
          <h1>Arma tu encuentro</h1>
          <p className="events-intro__lede">
            Iquiti significa «tejer». Propón un evento gratuito para la comunidad y úsalo para compartir lo que sabes,
            aprender en grupo o abrir Iquiti a más personas como tú.
          </p>
        </div>
        <Link className="button button--primary" href="/galeria/encuentros/nuevo">
          Proponer un encuentro <ArrowRight size={16} />
        </Link>
      </header>

      <section aria-labelledby="event-kinds-title" className="events-block">
        <div className="events-block__head">
          <h2 id="event-kinds-title">Tres tamaños</h2>
          <p>Cada uno tiene su propio formulario. Elige el que más se parezca a lo que imaginas.</p>
        </div>
        <ol className="events-sizes">
          {EVENT_KINDS.map((kind, index) => (
            <li key={kind.kind}>
              <Link className="events-size" href={`/galeria/encuentros/nuevo?tipo=${kind.kind}`}>
                <span className="events-size__index" aria-hidden>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="events-size__name">
                  <strong>{kind.name}</strong>
                  <small>{kind.tagline}</small>
                </span>
                <span className="events-size__about">
                  <span>{kind.description}</span>
                  <small>{kind.examples}</small>
                </span>
                <dl className="events-size__facts">
                  <div>
                    <dt>Personas</dt>
                    <dd>
                      {kind.minAttendees}–{kind.maxAttendees}
                    </dd>
                  </div>
                  <div>
                    <dt>Avisa con</dt>
                    <dd>{kind.leadDays} días</dd>
                  </div>
                  <div>
                    <dt>Dura hasta</dt>
                    <dd>{kind.maxHours} h</dd>
                  </div>
                </dl>
                <ArrowUpRight aria-hidden className="events-size__go" size={18} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="events-split">
        <section aria-labelledby="my-proposals-title" className="events-block">
          <div className="events-block__head">
            <h2 id="my-proposals-title">Mis propuestas</h2>
          </div>
          {proposals.length === 0 ? (
            <p className="events-none">
              Aún no propones nada. Cuando lo hagas, aquí verás en qué va tu propuesta y podrás platicar con el equipo.
            </p>
          ) : (
            <ul className="proposal-list">
              {proposals.map((proposal) => {
                const shown = proposal.selectedDate ?? proposal.dates[0];
                const slot = shown ? formatEventSlot(shown.startsAt, shown.endsAt) : null;
                return (
                  <li key={proposal.id}>
                    <Link className="proposal-list__item" href={`/galeria/encuentros/${proposal.id}`}>
                      <span className="proposal-list__body">
                        <small>{kindName(proposal.kind)}</small>
                        <strong>{proposal.title}</strong>
                        {slot ? (
                          <span>
                            {proposal.selectedDate ? "Confirmado: " : "1ª opción: "}
                            {slot.date} · {slot.time}
                          </span>
                        ) : null}
                      </span>
                      <StatusPill tone={EVENT_STATUS_TONES[proposal.status]}>
                        {EVENT_STATUS_LABELS[proposal.status]}
                      </StatusPill>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="event-rules-title" className="events-block">
          <div className="events-block__head">
            <h2 id="event-rules-title">Acuerdos del espacio</h2>
            <p>Lo que pedimos a cualquier encuentro en Iquiti.</p>
          </div>
          <dl className="events-agreements">
            {EVENT_RULES.map((rule) => (
              <div key={rule.title}>
                <dt>{rule.title}</dt>
                <dd>{rule.body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
