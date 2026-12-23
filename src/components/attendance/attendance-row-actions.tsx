"use client";

import { Pencil, Trash2, X } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import {
  deleteAttendanceCheckInAction,
  updateAttendanceCheckInAction,
} from "@/app/(app)/admin/asistencia/actions";

export function AttendanceRowActions({
  checkInId,
  userName,
  initialDate,
  initialTime,
}: {
  checkInId: string;
  userName: string;
  initialDate: string;
  initialTime: string;
}) {
  const [editing, setEditing] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [pending, startTransition] = useTransition();

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateAttendanceCheckInAction(formData);
      if (result.status === "success") {
        toast.success(result.message);
        setEditing(false);
      } else if (result.message) {
        toast.error(result.message);
      }
    });
  }

  function handleDelete() {
    if (!window.confirm(`¿Eliminar la asistencia de ${userName}?`)) return;
    startTransition(async () => {
      const result = await deleteAttendanceCheckInAction(checkInId);
      if (result.status === "success") {
        toast.success(result.message);
      } else if (result.message) {
        toast.error(result.message);
      }
    });
  }

  return (
    <>
      <span className="attendance-list__row-actions">
        <button
          aria-label={`Corregir asistencia de ${userName}`}
          className="attendance-list__icon-btn"
          disabled={pending}
          onClick={() => {
            setAttendanceDate(initialDate);
            setTime(initialTime);
            setEditing(true);
          }}
          title="Corregir fecha u hora"
          type="button"
        >
          <Pencil size={14} />
        </button>
        <button
          aria-label={`Eliminar asistencia de ${userName}`}
          className="attendance-list__icon-btn attendance-list__icon-btn--danger"
          disabled={pending}
          onClick={handleDelete}
          title="Eliminar asistencia"
          type="button"
        >
          <Trash2 size={14} />
        </button>
      </span>

      {editing ? (
        <div
          aria-labelledby={`edit-attendance-${checkInId}`}
          aria-modal="true"
          className="attendance-modal__backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditing(false);
          }}
          role="dialog"
        >
          <div className="attendance-modal">
            <header className="attendance-modal__header">
              <div>
                <h2 id={`edit-attendance-${checkInId}`}>Corregir asistencia</h2>
                <p>{userName}</p>
              </div>
              <button
                aria-label="Cerrar"
                className="attendance-modal__close"
                onClick={() => setEditing(false)}
                type="button"
              >
                <X size={18} />
              </button>
            </header>

            <form className="attendance-modal__form" onSubmit={handleSave}>
              <input name="checkInId" type="hidden" value={checkInId} />
              <div className="attendance-modal__row">
                <label className="attendance-modal__field">
                  Fecha
                  <input
                    name="attendanceDate"
                    onChange={(event) => setAttendanceDate(event.target.value)}
                    required
                    type="date"
                    value={attendanceDate}
                  />
                </label>

                <label className="attendance-modal__field">
                  <span>
                    Hora <small className="attendance-modal__optional">(opcional)</small>
                  </span>
                  <input
                    name="time"
                    onChange={(event) => setTime(event.target.value)}
                    type="time"
                    value={time}
                  />
                </label>
              </div>
              <p className="attendance-modal__hint">
                Si dejas la hora vacía, se guardará a las 12:00.
              </p>

              <footer className="attendance-modal__footer">
                <button
                  className="button button--secondary"
                  onClick={() => setEditing(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button className="button button--primary" disabled={pending} type="submit">
                  {pending ? "Guardando…" : "Guardar cambios"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
