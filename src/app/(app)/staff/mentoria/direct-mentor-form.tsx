"use client";

import { Check, Search, UserPlus, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Avatar } from "@/components/ui";
import { assignDirectMentorAction, type MentoringActionState } from "@/modules/mentoring/actions";

export type MentorChoice = {
  id: string;
  name: string;
  email: string;
  activeMentees: number;
};

const initialState: MentoringActionState = { status: "idle", message: "" };

export function UnmentoredAssignControls({
  studentId,
  studentName,
  studentEmail,
  mentors,
  canClaimSelf,
}: {
  studentId: string;
  studentName: string;
  studentEmail: string;
  mentors: MentorChoice[];
  canClaimSelf: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedMentorId, setSelectedMentorId] = useState(mentors[0]?.id ?? "");
  const [query, setQuery] = useState("");

  const [assignState, assignAction, assignPending] = useActionState(
    assignDirectMentorAction,
    initialState,
  );
  const [claimState, claimAction, claimPending] = useActionState(
    assignDirectMentorAction,
    initialState,
  );

  useEffect(() => {
    if (assignState.status === "error") toast.error(assignState.message);
    if (assignState.status === "success") {
      toast.success(assignState.message);
      dialog.current?.close();
    }
  }, [assignState]);

  useEffect(() => {
    if (claimState.status === "error") toast.error(claimState.message);
    if (claimState.status === "success") toast.success(claimState.message);
  }, [claimState]);

  const busy = assignPending || claimPending;

  if (!mentors.length) {
    return <small className="mentoring-empty-hint">Sin mentores</small>;
  }

  const normalizedQuery = query.trim().toLocaleLowerCase("es-MX");
  const filteredMentors = normalizedQuery
    ? mentors.filter(
        (mentor) =>
          mentor.name.toLocaleLowerCase("es-MX").includes(normalizedQuery) ||
          mentor.email.toLocaleLowerCase("es-MX").includes(normalizedQuery),
      )
    : mentors;
  const lowestLoad = mentors[0]?.activeMentees ?? 0;

  function openModal() {
    setQuery("");
    setSelectedMentorId(mentors[0]?.id ?? "");
    dialog.current?.showModal();
  }

  return (
    <>
      <span className="mentoring-row-actions">
        {canClaimSelf ? (
          <form action={claimAction}>
            <input name="studentUserId" type="hidden" value={studentId} />
            <input name="mentorUserId" type="hidden" value="self" />
            <button
              className="button button--ghost mentoring-row-actions__btn"
              disabled={busy}
              title={`Asignarte como mentor de ${studentName}`}
              type="submit"
            >
              {claimPending ? "Tomando…" : "Tomar"}
            </button>
          </form>
        ) : null}

        <button
          className="button button--secondary mentoring-row-actions__btn"
          disabled={busy}
          onClick={openModal}
          type="button"
        >
          <UserPlus aria-hidden="true" size={14} />
          Asignar
        </button>
      </span>

      <dialog className="quick-user-modal mentoring-assign-modal" ref={dialog}>
        <div className="quick-user-modal__header">
          <div className="quick-user-modal__title">
            <div className="quick-user-modal__heading-row">
              <h2>Asignar mentor</h2>
              <span className="quick-user-modal__pill is-active">Autodidacta</span>
            </div>
            <p className="quick-user-modal__subtitle">
              {studentName} · {studentEmail}
            </p>
          </div>
          <button
            aria-label="Cerrar"
            className="quick-user-modal__close"
            onClick={() => dialog.current?.close()}
            type="button"
          >
            <X />
          </button>
        </div>

        <form
          action={assignAction}
          className="quick-user-modal__form"
          id={`assign-mentor-${studentId}`}
        >
          <input name="studentUserId" type="hidden" value={studentId} />
          <input name="mentorUserId" type="hidden" value={selectedMentorId} />

          {mentors.length > 5 ? (
            <label className="mentoring-picker-search">
              <span className="sr-only">Buscar mentor</span>
              <Search aria-hidden="true" size={14} />
              <input
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar mentor por nombre o correo…"
                type="search"
                value={query}
              />
            </label>
          ) : null}

          <div className="mentoring-picker-list" role="radiogroup" aria-label="Mentores disponibles">
            {filteredMentors.length ? (
              filteredMentors.map((mentor) => {
                const selected = selectedMentorId === mentor.id;
                const recommended = mentor.activeMentees === lowestLoad;
                return (
                  <button
                    aria-checked={selected}
                    className={`mentoring-picker-option${selected ? " is-selected" : ""}`}
                    key={mentor.id}
                    onClick={() => setSelectedMentorId(mentor.id)}
                    role="radio"
                    type="button"
                  >
                    <Avatar
                      color={mentor.activeMentees === 0 ? "green" : "yellow"}
                      name={mentor.name}
                      size="sm"
                    />
                    <span className="mentoring-picker-option__meta">
                      <strong>{mentor.name}</strong>
                      <small>{mentor.email}</small>
                    </span>
                    <span className="mentoring-picker-option__load">
                      <span>
                        {mentor.activeMentees === 0
                          ? "Disponible"
                          : `${mentor.activeMentees} ${mentor.activeMentees === 1 ? "activo" : "activos"}`}
                      </span>
                      {recommended ? <small>Menor carga</small> : null}
                    </span>
                    <span aria-hidden="true" className="mentoring-picker-option__check">
                      {selected ? <Check size={14} strokeWidth={2.4} /> : null}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="mentoring-modal__hint">Ningún mentor coincide con tu búsqueda.</p>
            )}
          </div>
        </form>

        <div className="quick-user-modal__footer">
          <span className="mentoring-modal__hint">
            Ordenados por menor carga activa.
          </span>
          <div className="quick-user-modal__footer-actions">
            <button
              className="button button--ghost quick-user-modal__btn"
              disabled={busy}
              onClick={() => dialog.current?.close()}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="button button--primary quick-user-modal__btn"
              disabled={busy || !selectedMentorId}
              form={`assign-mentor-${studentId}`}
              type="submit"
            >
              {assignPending ? "Asignando…" : "Confirmar"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
