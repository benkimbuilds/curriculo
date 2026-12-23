"use client";

import { AlertTriangle } from "lucide-react";
import { startTransition, useActionState, useEffect, type FormEvent } from "react";
import { toast } from "sonner";

import { decideProposalAction, type AdminEventActionState } from "../actions";

export type DecisionDateOption = {
  id: string;
  position: number;
  date: string;
  time: string;
  selected: boolean;
  conflicts: { proposalId: string; title: string; confirmed: boolean; time: string }[];
};

const initialState: AdminEventActionState = { status: "idle", message: "" };

export function DecisionPanel({
  proposalId,
  dates,
  status,
}: {
  proposalId: string;
  dates: DecisionDateOption[];
  status: string;
}) {
  const [state, formAction, pending] = useActionState(decideProposalAction, initialState);

  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    toast[state.status === "success" ? "success" : "error"](state.message);
  }, [state]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(formData));
  }

  const defaultDate = dates.find((date) => date.selected) ?? dates.find((date) => date.conflicts.length === 0) ?? dates[0];

  return (
    <form className="form-stack decision-panel" onSubmit={submit}>
      <input name="proposalId" type="hidden" value={proposalId} />
      <fieldset className="decision-panel__dates">
        <legend>Fecha a confirmar</legend>
        {dates.map((date) => (
          <label className={`decision-date${date.conflicts.length ? " has-conflict" : ""}`} key={date.id}>
            <input defaultChecked={date.id === defaultDate?.id} name="dateId" type="radio" value={date.id} />
            <span className="decision-date__body">
              <span className="decision-date__title">
                <em>Opción {date.position}</em> {date.date}
              </span>
              <small>{date.time}</small>
              {date.conflicts.length > 0 ? (
                <span className="decision-date__conflicts">
                  <AlertTriangle size={14} />
                  <span>
                    Se cruza con:{" "}
                    {date.conflicts.map((conflict, index) => (
                      <span key={conflict.proposalId}>
                        {index > 0 ? ", " : ""}
                        <a href={`/admin/encuentros/${conflict.proposalId}`}>{conflict.title}</a> ({conflict.time},{" "}
                        {conflict.confirmed ? "confirmado" : "en revisión"})
                      </span>
                    ))}
                  </span>
                </span>
              ) : (
                <span className="decision-date__free">Sin cruces con otros encuentros de la plataforma</span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <p className="form-hint">
        Confirma también con la agenda interna de la Utopía: aquí solo aparecen los encuentros propuestos en la
        plataforma.
      </p>
      <label>
        Comentario para la persona
        <textarea
          maxLength={2000}
          name="note"
          placeholder="Obligatorio si pides ajustes o no apruebas. Se envía por correo y queda en la conversación."
          rows={3}
        />
      </label>
      <div className="decision-panel__actions">
        <button className="button button--primary" disabled={pending} name="decision" type="submit" value="approve">
          {status === "approved" ? "Cambiar fecha confirmada" : "Aprobar con esta fecha"}
        </button>
        <button className="button button--ghost" disabled={pending} name="decision" type="submit" value="request_changes">
          Pedir ajustes
        </button>
        <button className="button button--ghost decision-panel__reject" disabled={pending} name="decision" type="submit" value="reject">
          No aprobar
        </button>
      </div>
    </form>
  );
}
