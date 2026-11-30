"use client";

import { Flag, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  reportGalleryCommentAction,
  type ModerationActionState,
} from "@/modules/community/moderation-actions";

const initialState: ModerationActionState = { status: "idle" };

const reasonOptions = [
  { value: "harassment", label: "Acoso" },
  { value: "personal_information", label: "Datos personales" },
  { value: "hate_or_discrimination", label: "Odio o discriminación" },
  { value: "sexual_content", label: "Contenido sexual" },
  { value: "spam", label: "Spam" },
  { value: "other_safety_concern", label: "Otro riesgo de seguridad" },
] as const;

export function CommentReportButton({
  commentId,
  authorName,
}: {
  commentId: string;
  authorName: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastToast = useRef<number | undefined>(undefined);
  const [reason, setReason] = useState<string>("harassment");
  const [details, setDetails] = useState("");
  const [state, action, pending] = useActionState(
    reportGalleryCommentAction,
    initialState,
  );

  useEffect(() => {
    if (state.status === "idle" || !state.timestamp) return;
    if (lastToast.current === state.timestamp) return;
    lastToast.current = state.timestamp;
    if (state.status === "success") {
      toast.success(state.message ?? "Reporte enviado.");
      dialog.current?.close();
    } else if (state.status === "error") {
      toast.error(state.message ?? "No pudimos enviar el reporte.");
    }
  }, [state]);

  const openModal = () => {
    setReason("harassment");
    setDetails("");
    dialog.current?.showModal();
  };

  return (
    <>
      <button
        className="comment-item__action comment-item__action--report"
        onClick={openModal}
        type="button"
      >
        <Flag aria-hidden="true" size={12} />
        Reportar
      </button>

      <dialog className="quick-user-modal moderation-case-modal" ref={dialog}>
        <div className="quick-user-modal__panel">
          <header className="quick-user-modal__head">
            <div>
              <h2>Reportar comentario</h2>
              <p>Comentario de {authorName}</p>
            </div>
            <button
              aria-label="Cerrar"
              className="quick-user-modal__close"
              onClick={() => dialog.current?.close()}
              type="button"
            >
              <X size={18} />
            </button>
          </header>

          <form action={action} className="quick-user-modal__form">
            <input name="commentId" type="hidden" value={commentId} />

            <label className="moderation-note-field">
              <span>Motivo del reporte</span>
              <select
                name="reason"
                onChange={(event) => setReason(event.target.value)}
                required
                value={reason}
              >
                {reasonOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="moderation-note-field">
              <span>Detalles adicionales (opcional)</span>
              <textarea
                maxLength={500}
                name="details"
                onChange={(event) => setDetails(event.target.value)}
                placeholder="Ayuda al equipo de moderación con un poco de contexto…"
                rows={2}
                value={details}
              />
            </label>

            <footer className="quick-user-modal__foot">
              <button
                className="button button--ghost quick-user-modal__btn"
                disabled={pending}
                onClick={() => dialog.current?.close()}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="button button--primary quick-user-modal__btn"
                disabled={pending}
                type="submit"
              >
                {pending ? "Enviando…" : "Enviar reporte"}
              </button>
            </footer>
          </form>
        </div>
      </dialog>
    </>
  );
}
