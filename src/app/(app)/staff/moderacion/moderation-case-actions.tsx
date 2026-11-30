"use client";

import { Check, ExternalLink, EyeOff, ShieldCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { StatusPill } from "@/components/ui";
import {
  claimModerationReportAction,
  resolveModerationReportAction,
  type ModerationActionState,
} from "@/modules/community/moderation-actions";
import type {
  ModerationDecision,
  ModerationSeverity,
  ModerationTargetType,
} from "@/modules/community/moderation-hub";

const initialState: ModerationActionState = { status: "idle" };

const decisionOptions: Array<{
  value: ModerationDecision;
  title: string;
  description: string;
  icon: "hide" | "remove" | "dismiss";
}> = [
  {
    value: "hide",
    title: "Ocultar contenido",
    description: "Deja de mostrarse en la galería. Se puede restaurar después.",
    icon: "hide",
  },
  {
    value: "remove",
    title: "Eliminar contenido",
    description: "Retira por infracción grave y queda registrado en bitácora.",
    icon: "remove",
  },
  {
    value: "dismiss",
    title: "Descartar reporte",
    description: "El contenido no infringe las reglas y permanece visible.",
    icon: "dismiss",
  },
];

export function ModerationCaseActions({
  reportId,
  targetType,
  submissionId,
  projectTitle,
  commentExcerpt,
  authorName,
  reporterName,
  reasonLabel,
  severity,
  details,
  status,
  relatedReportCount,
}: {
  reportId: string;
  targetType: ModerationTargetType;
  submissionId: string;
  projectTitle: string;
  commentExcerpt: string | null;
  authorName: string;
  reporterName: string;
  reasonLabel: string;
  severity: ModerationSeverity;
  details: string | null;
  status: "open" | "reviewing";
  relatedReportCount: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastClaimToast = useRef<number | undefined>(undefined);
  const lastResolveToast = useRef<number | undefined>(undefined);

  const [decision, setDecision] = useState<ModerationDecision>("hide");
  const [note, setNote] = useState("");

  const [claimState, claimAction, claimPending] = useActionState(
    claimModerationReportAction,
    initialState,
  );
  const [resolveState, resolveAction, resolvePending] = useActionState(
    resolveModerationReportAction,
    initialState,
  );

  useEffect(() => {
    if (claimState.status === "idle" || !claimState.timestamp) return;
    if (lastClaimToast.current === claimState.timestamp) return;
    lastClaimToast.current = claimState.timestamp;
    if (claimState.status === "success") {
      toast.success(claimState.message ?? "Caso tomado en revisión.");
    } else if (claimState.status === "error") {
      toast.error(claimState.message ?? "No pudimos tomar el caso.");
    }
  }, [claimState]);

  useEffect(() => {
    if (resolveState.status === "idle" || !resolveState.timestamp) return;
    if (lastResolveToast.current === resolveState.timestamp) return;
    lastResolveToast.current = resolveState.timestamp;
    if (resolveState.status === "success") {
      toast.success(resolveState.message ?? "Decisión registrada.");
      dialog.current?.close();
    } else if (resolveState.status === "error") {
      toast.error(resolveState.message ?? "No pudimos registrar la decisión.");
    }
  }, [resolveState]);

  const openModal = () => {
    setDecision("hide");
    setNote("");
    dialog.current?.showModal();
  };

  const closeModal = () => dialog.current?.close();
  const busy = claimPending || resolvePending;

  return (
    <>
      <span className="mentoring-row-actions">
        {status === "open" ? (
          <form action={claimAction}>
            <input name="reportId" type="hidden" value={reportId} />
            <button
              className="button button--ghost"
              disabled={busy}
              title="Tomar este reporte en revisión"
              type="submit"
            >
              {claimPending ? "Tomando…" : "Tomar"}
            </button>
          </form>
        ) : null}

        <button
          className="button button--secondary"
          disabled={busy}
          onClick={openModal}
          type="button"
        >
          Revisar
        </button>
      </span>

      <dialog className="quick-user-modal moderation-case-modal" ref={dialog}>
        <div className="quick-user-modal__panel">
          <header className="quick-user-modal__head">
            <div>
              <h2>Revisar reporte</h2>
              <p>
                {targetType === "comment" ? "Comentario en" : "Proyecto"} ·{" "}
                <strong>{projectTitle}</strong>
              </p>
            </div>
            <button
              aria-label="Cerrar"
              className="quick-user-modal__close"
              onClick={closeModal}
              type="button"
            >
              <X size={18} />
            </button>
          </header>

          <div className="moderation-case-summary">
            <div className="moderation-case-summary__badges">
              <StatusPill
                tone={
                  severity === "high"
                    ? "alert"
                    : severity === "medium"
                      ? "warm"
                      : "neutral"
                }
              >
                {reasonLabel}
              </StatusPill>
              <StatusPill tone="neutral">
                {targetType === "comment" ? "Comentario" : "Proyecto"}
              </StatusPill>
              {relatedReportCount > 1 ? (
                <StatusPill tone="warm">
                  {relatedReportCount} reportes activos
                </StatusPill>
              ) : null}
            </div>

            {commentExcerpt ? (
              <blockquote className="moderation-excerpt">“{commentExcerpt}”</blockquote>
            ) : null}

            <dl className="moderation-case-meta">
              <div>
                <dt>Autor</dt>
                <dd>{authorName}</dd>
              </div>
              <div>
                <dt>Reportado por</dt>
                <dd>{reporterName}</dd>
              </div>
            </dl>

            {details ? (
              <div className="moderation-case-details">
                <span>Detalle del reporte</span>
                <p>{details}</p>
              </div>
            ) : null}

            <Link
              className="text-link moderation-case-link"
              href={`/galeria/${submissionId}`}
              target="_blank"
            >
              Abrir en la galería <ExternalLink size={14} />
            </Link>
          </div>

          <form action={resolveAction} className="quick-user-modal__form">
            <input name="reportId" type="hidden" value={reportId} />
            <input name="decision" type="hidden" value={decision} />

            <div
              aria-label="Decisión de moderación"
              className="mentoring-picker-list"
              role="radiogroup"
            >
              {decisionOptions.map((option) => {
                const selected = decision === option.value;
                return (
                  <button
                    aria-checked={selected}
                    className={`mentoring-picker-option moderation-decision-option${selected ? " is-selected" : ""}`}
                    key={option.value}
                    onClick={() => setDecision(option.value)}
                    role="radio"
                    type="button"
                  >
                    <span aria-hidden="true" className="moderation-decision-option__icon">
                      {option.icon === "hide" ? (
                        <EyeOff size={15} />
                      ) : option.icon === "remove" ? (
                        <Trash2 size={15} />
                      ) : (
                        <ShieldCheck size={15} />
                      )}
                    </span>
                    <span className="mentoring-picker-option__meta">
                      <strong>{option.title}</strong>
                      <small>{option.description}</small>
                    </span>
                    <span aria-hidden="true" className="mentoring-picker-option__check">
                      {selected ? <Check size={12} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="moderation-note-field">
              <span>Nota interna (se guarda en la bitácora)</span>
              <textarea
                maxLength={500}
                name="note"
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ej. Contiene correo personal visible en capturas..."
                rows={2}
                value={note}
              />
            </label>

            {relatedReportCount > 1 && decision !== "dismiss" ? (
              <p className="mentoring-modal__hint">
                Al ocultar o eliminar se cerrarán los {relatedReportCount} reportes
                abiertos sobre este mismo contenido.
              </p>
            ) : null}

            <footer className="quick-user-modal__foot">
              <button
                className="button button--ghost quick-user-modal__btn"
                disabled={resolvePending}
                onClick={closeModal}
                type="button"
              >
                Cancelar
              </button>
              <button
                className={`button ${decision === "remove" ? "button--danger" : "button--primary"} quick-user-modal__btn`}
                disabled={resolvePending}
                type="submit"
              >
                {resolvePending ? "Guardando…" : "Confirmar decisión"}
              </button>
            </footer>
          </form>
        </div>
      </dialog>
    </>
  );
}
