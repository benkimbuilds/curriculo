"use client";

import { Pencil, UserMinus, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  endDirectMentorWithStateAction,
  reassignDirectMentorAction,
  type MentoringActionState,
} from "@/modules/mentoring/actions";
import type { MentorChoice } from "./direct-mentor-form";

const initialState: MentoringActionState = { status: "idle", message: "" };

export function AssignmentQuickActions({
  assignmentId,
  studentName,
  studentEmail,
  currentMentorId,
  mode,
  cohortName,
  mentors,
  variant = "icon",
}: {
  assignmentId: string;
  studentName: string;
  studentEmail: string;
  currentMentorId: string;
  mode: "self_paced" | "facilitated";
  cohortName: string | null;
  mentors: MentorChoice[];
  variant?: "icon" | "button";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedMentorId, setSelectedMentorId] = useState(currentMentorId);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const [reassignState, reassignAction, reassignPending] = useActionState(
    reassignDirectMentorAction,
    initialState,
  );
  const [endState, endAction, endPending] = useActionState(
    endDirectMentorWithStateAction,
    initialState,
  );

  useEffect(() => {
    if (reassignState.status === "success") {
      toast.success(reassignState.message);
      dialog.current?.close();
    }
    if (reassignState.status === "error") toast.error(reassignState.message);
  }, [reassignState]);

  useEffect(() => {
    if (endState.status === "success") {
      toast.success(endState.message);
      dialog.current?.close();
    }
    if (endState.status === "error") toast.error(endState.message);
  }, [endState]);

  const busy = reassignPending || endPending;

  function openModal() {
    setSelectedMentorId(currentMentorId);
    setConfirmEnd(false);
    dialog.current?.showModal();
  }

  return (
    <>
      {variant === "button" ? (
        <button className="button button--secondary" onClick={openModal} type="button">
          <Pencil aria-hidden="true" size={14} />
          Gestionar mentoría
        </button>
      ) : (
        <button
          aria-label={`Gestionar mentoría de ${studentName}`}
          className="data-table__row-link"
          onClick={openModal}
          type="button"
        >
          <Pencil />
        </button>
      )}

      <dialog className="quick-user-modal" ref={dialog}>
        <div className="quick-user-modal__header">
          <div className="quick-user-modal__title">
            <div className="quick-user-modal__heading-row">
              <h2>Gestionar mentoría</h2>
              <span className="quick-user-modal__pill is-active">
                {mode === "facilitated" ? (cohortName ?? "Cohorte") : "Autodidacta"}
              </span>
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
          action={reassignAction}
          className="quick-user-modal__form"
          id={`reassign-mentor-${assignmentId}`}
        >
          <input name="assignmentId" type="hidden" value={assignmentId} />
          <label>
            Mentor asignado
            <select
              disabled={busy}
              name="mentorUserId"
              onChange={(event) => setSelectedMentorId(event.target.value)}
              value={selectedMentorId}
            >
              {mentors.map((mentor) => (
                <option key={mentor.id} value={mentor.id}>
                  {mentor.name} · {mentor.activeMentees}{" "}
                  {mentor.activeMentees === 1 ? "activo" : "activos"}
                  {mentor.id === currentMentorId ? " (actual)" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="mentoring-modal__hint">
            Al cambiar de mentor se conserva todo el historial de avance y las notas de seguimiento.
          </p>
        </form>

        <div className="quick-user-modal__footer">
          {confirmEnd ? (
            <form action={endAction} className="mentoring-modal__confirm-end">
              <input name="assignmentId" type="hidden" value={assignmentId} />
              <button
                className="button button--danger quick-user-modal__btn"
                disabled={busy}
                type="submit"
              >
                <UserMinus aria-hidden="true" size={14} />
                {endPending ? "Retirando…" : "Confirmar retiro"}
              </button>
              <button
                className="button button--ghost quick-user-modal__btn"
                disabled={busy}
                onClick={() => setConfirmEnd(false)}
                type="button"
              >
                No retirar
              </button>
            </form>
          ) : (
            <button
              className="button button--danger quick-user-modal__btn"
              disabled={busy}
              onClick={() => setConfirmEnd(true)}
              title="Finalizar esta asignación sin borrar el historial del estudiante"
              type="button"
            >
              <UserMinus aria-hidden="true" size={14} />
              Retirar mentoría
            </button>
          )}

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
              disabled={busy || selectedMentorId === currentMentorId}
              form={`reassign-mentor-${assignmentId}`}
              type="submit"
            >
              {reassignPending ? "Guardando…" : "Guardar cambio"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
