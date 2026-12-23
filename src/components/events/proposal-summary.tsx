import { eventFormatLabel, eventNeedLabel, getEventKind } from "@/modules/events/catalog";

export function ProposalSummary({
  proposal,
}: {
  proposal: {
    kind: string;
    summary: string;
    format: string;
    expectedAttendees: number;
    details: Record<string, string>;
    needs: string[];
    branchName: string;
  };
}) {
  const kind = getEventKind(proposal.kind);
  const fields = kind?.fields.filter((field) => proposal.details[field.name]) ?? [];

  return (
    <div className="proposal-summary">
      <p className="proposal-summary__text">{proposal.summary}</p>
      <dl className="proposal-summary__facts">
        <div>
          <dt>Tipo</dt>
          <dd>
            {kind?.name ?? proposal.kind} · {kind?.tagline}
          </dd>
        </div>
        <div>
          <dt>Formato</dt>
          <dd>{eventFormatLabel(proposal.format)}</dd>
        </div>
        <div>
          <dt>Asistentes esperados</dt>
          <dd>{proposal.expectedAttendees} personas</dd>
        </div>
        <div>
          <dt>Sede</dt>
          <dd>{proposal.branchName}</dd>
        </div>
      </dl>
      {fields.map((field) => (
        <div className="proposal-summary__field" key={field.name}>
          <h4>{field.label}</h4>
          <p>{proposal.details[field.name]}</p>
        </div>
      ))}
      <div className="proposal-summary__field">
        <h4>Necesidades del espacio</h4>
        {proposal.needs.length > 0 ? (
          <ul className="proposal-summary__needs">
            {proposal.needs.map((need) => (
              <li key={need}>{eventNeedLabel(need)}</li>
            ))}
          </ul>
        ) : (
          <p>No solicitó equipo adicional.</p>
        )}
      </div>
    </div>
  );
}
