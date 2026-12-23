"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ProposalCalendar, type CalendarSlotDraft } from "@/components/events/proposal-calendar";

import { cancelProposalAction, updateProposalDatesAction, type EventActionState } from "../actions";

const initialState: EventActionState = { status: "idle", message: "" };

function useToastState(state: EventActionState, onSuccess?: () => void) {
  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    toast[state.status === "success" ? "success" : "error"](state.message);
    if (state.status === "success") onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

export function RescheduleForm({
  proposalId,
  todayKey,
  leadDays,
  maxHours,
  kindName,
  initialSlots,
  defaultOpen,
}: {
  proposalId: string;
  todayKey: string;
  leadDays: number;
  maxHours: number;
  kindName: string;
  initialSlots: CalendarSlotDraft[];
  defaultOpen: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateProposalDatesAction, initialState);
  const [open, setOpen] = useState(defaultOpen);
  useToastState(state, () => setOpen(false));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  if (!open) {
    return (
      <button className="button button--ghost" onClick={() => setOpen(true)} type="button">
        Cambiar mis fechas
      </button>
    );
  }

  return (
    <form className="form-stack proposal-reschedule" onSubmit={submit}>
      <input name="proposalId" type="hidden" value={proposalId} />
      <ProposalCalendar
        initialSlots={initialSlots}
        kindName={kindName}
        leadDays={leadDays}
        maxHours={maxHours}
        todayKey={todayKey}
      />
      <div className="proposal-reschedule__actions">
        <button className="button button--primary" disabled={pending} type="submit">
          {pending ? "Guardando…" : "Guardar nuevas fechas"}
        </button>
        <button className="button button--ghost" onClick={() => setOpen(false)} type="button">
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function CancelProposalButton({ proposalId }: { proposalId: string }) {
  const [state, formAction, pending] = useActionState(cancelProposalAction, initialState);
  useToastState(state);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm("¿Seguro que quieres cancelar esta propuesta? No se puede deshacer.")) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={submit}>
      <input name="proposalId" type="hidden" value={proposalId} />
      <button className="button button--ghost proposal-cancel" disabled={pending} type="submit">
        {pending ? "Cancelando…" : "Cancelar propuesta"}
      </button>
    </form>
  );
}
