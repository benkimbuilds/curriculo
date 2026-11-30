"use client";

import { RotateCcw, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  restoreModeratedContentAction,
  type ModerationActionState,
} from "@/modules/community/moderation-actions";
import type { ModerationTargetType } from "@/modules/community/moderation-hub";

const initialState: ModerationActionState = { status: "idle" };

export function RestoreContentAction({
  targetType,
  targetId,
  projectTitle,
  commentExcerpt,
}: {
  targetType: ModerationTargetType;
  targetId: string;
  projectTitle: string;
  commentExcerpt: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastToast = useRef<number | undefined>(undefined);
  const [note, setNote] = useState("");
  const [state, action, pending] = useActionState(
    restoreModeratedContentAction,
    initialState,
  );

  useEffect(() => {
    if (state.status === "idle" || !state.timestamp) return;
    if (lastToast.current === state.timestamp) return;
    lastToast.current = state.timestamp;
    if (state.status === "success") {
      toast.success(state.message ?? "Contenido restaurado.");
      dialog.current?.close();
    } else if (state.status === "error") {
      toast.error(state.message ?? "No pudimos restaurar el contenido.");
    }
  }, [state]);

  const openModal = () => {
    setNote("");
    dialog.current?.showModal();
  };

  return (
    <>
      <span className="mentoring-row-actions">
        <button
          className="button button--ghost"
          disabled={pending}
          onClick={openModal}
          type="button"
        >
          <RotateCcw aria-hidden="true" size={13} />
          Restaurar
        </button>
      </span>

      <dialog className="quick-user-modal moderation-case-modal" ref={dialog}>
        <div className="quick-user-modal__panel">
          <header className="quick-user-modal__head">
            <div>
              <h2>
                Restaurar {targetType === "comment" ? "comentario" : "proyecto"}
              </h2>
              <p>{projectTitle}</p>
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

          {commentExcerpt ? (
            <blockquote className="moderation-excerpt">“{commentExcerpt}”</blockquote>
          ) : null}

          <form action={action} className="quick-user-modal__form">
            <input name="targetType" type="hidden" value={targetType} />
            <input name="targetId" type="hidden" value={targetId} />

            <label className="moderation-note-field">
              <span>Motivo de restauración (opcional)</span>
              <textarea
                maxLength={500}
                name="note"
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ej. El estudiante retiró los datos personales..."
                rows={2}
                value={note}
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
                {pending ? "Restaurando…" : "Restaurar"}
              </button>
            </footer>
          </form>
        </div>
      </dialog>
    </>
  );
}
