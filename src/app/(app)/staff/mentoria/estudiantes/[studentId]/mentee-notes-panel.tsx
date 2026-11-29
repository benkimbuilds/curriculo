"use client";

import { Calendar, CheckCircle2, MessageSquarePlus, RotateCcw } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";

import { StatusPill } from "@/components/ui";
import {
  addMenteeNoteAction,
  toggleMenteeNoteAction,
  type MentoringActionState,
} from "@/modules/mentoring/actions";
import type { InterventionCategory } from "@/modules/staff/types";

export type SerializedMenteeNote = {
  id: string;
  authorName: string;
  category: InterventionCategory;
  note: string;
  followUpAt: string | null;
  overdue: boolean;
  resolvedAt: string | null;
  createdAt: string;
};

const categoryLabels: Record<InterventionCategory, string> = {
  academic_support: "Apoyo académico",
  attendance_follow_up: "Seguimiento de ritmo",
  technical_support: "Apoyo técnico",
  wellbeing_check_in: "Contacto de bienestar",
  accommodation: "Ajuste de apoyo",
  other: "Otro",
};

const initialState: MentoringActionState = { status: "idle", message: "" };

function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function NoteResolutionButton({ noteId, resolved }: { noteId: string; resolved: boolean }) {
  const [state, formAction, pending] = useActionState(toggleMenteeNoteAction, initialState);

  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") toast.error(state.message);
  }, [state]);

  return (
    <form action={formAction}>
      <input name="noteId" type="hidden" value={noteId} />
      <input name="resolved" type="hidden" value={resolved ? "false" : "true"} />
      <button className="button button--ghost mentee-note__toggle" disabled={pending} type="submit">
        {resolved ? (
          <>
            <RotateCcw aria-hidden="true" size={13} />
            {pending ? "Reabriendo…" : "Reabrir"}
          </>
        ) : (
          <>
            <CheckCircle2 aria-hidden="true" size={13} />
            {pending ? "Cerrando…" : "Resolver"}
          </>
        )}
      </button>
    </form>
  );
}

export function MenteeNotesPanel({
  studentId,
  notes,
}: {
  studentId: string;
  notes: SerializedMenteeNote[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(addMenteeNoteAction, initialState);

  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      formRef.current?.reset();
    }
    if (state.status === "error") toast.error(state.message);
  }, [state]);

  const openNotes = notes.filter((note) => !note.resolvedAt);
  const resolvedNotes = notes.filter((note) => Boolean(note.resolvedAt));

  return (
    <section className="admin-user-card mentee-notes-card">
      <div className="admin-user-card__head">
        <div>
          <p className="eyebrow">Acompañamiento privado</p>
          <h2>Notas y seguimientos</h2>
        </div>
        <StatusPill tone={openNotes.length ? "warm" : "neutral"}>
          {openNotes.length} {openNotes.length === 1 ? "abierta" : "abiertas"}
        </StatusPill>
      </div>

      <form action={formAction} className="form-stack mentee-notes-form" ref={formRef}>
        <input name="studentUserId" type="hidden" value={studentId} />
        <label>
          Categoría
          <select defaultValue="academic_support" disabled={pending} name="category">
            {Object.entries(categoryLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nota privada del equipo
          <textarea
            disabled={pending}
            maxLength={2000}
            minLength={3}
            name="note"
            placeholder="Acuerdos de la sesión, bloqueos detectados o siguiente paso…"
            required
            rows={3}
          />
        </label>
        <label>
          Recordatorio de seguimiento (opcional)
          <input disabled={pending} name="followUpAt" type="datetime-local" />
        </label>
        <button className="button button--primary" disabled={pending} type="submit">
          <MessageSquarePlus aria-hidden="true" size={15} />
          {pending ? "Guardando…" : "Guardar nota"}
        </button>
      </form>

      {openNotes.length ? (
        <div className="mentee-notes-list">
          {openNotes.map((note) => {
            const overdue = note.overdue;
            return (
              <article className={`mentee-note${overdue ? " is-overdue" : ""}`} key={note.id}>
                <div className="mentee-note__head">
                  <StatusPill tone={overdue ? "warm" : "neutral"}>
                    {categoryLabels[note.category]}
                  </StatusPill>
                  <NoteResolutionButton noteId={note.id} resolved={false} />
                </div>
                <p className="mentee-note__body">{note.note}</p>
                <div className="mentee-note__meta">
                  <small>
                    {note.authorName} · {formatDateTime(note.createdAt)}
                  </small>
                  {note.followUpAt ? (
                    <small className={overdue ? "mentee-note__due is-overdue" : "mentee-note__due"}>
                      <Calendar aria-hidden="true" size={12} />
                      {overdue ? "Vencido: " : "Seguimiento: "}
                      {formatDateTime(note.followUpAt)}
                    </small>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="admin-user-detail__empty">
          Todavía no hay notas abiertas para este estudiante.
        </p>
      )}

      {resolvedNotes.length ? (
        <details className="mentee-notes-resolved">
          <summary>
            Resueltas ({resolvedNotes.length})
          </summary>
          <div className="mentee-notes-list">
            {resolvedNotes.map((note) => (
              <article className="mentee-note is-resolved" key={note.id}>
                <div className="mentee-note__head">
                  <StatusPill tone="good">{categoryLabels[note.category]}</StatusPill>
                  <NoteResolutionButton noteId={note.id} resolved />
                </div>
                <p className="mentee-note__body">{note.note}</p>
                <div className="mentee-note__meta">
                  <small>
                    {note.authorName} · {formatDateTime(note.createdAt)}
                  </small>
                  {note.resolvedAt ? (
                    <small>Resuelta el {formatDateTime(note.resolvedAt)}</small>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
