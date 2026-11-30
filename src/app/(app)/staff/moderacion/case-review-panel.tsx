"use client";

import { Check, EyeOff, ExternalLink, ShieldCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import { StatusPill } from "@/components/ui";
import {
  claimModerationCaseAction,
  resolveModerationCaseAction,
  type ModerationActionState,
} from "@/modules/community/moderation-actions";
import {
  NOTE_TEMPLATES,
  REPORT_REASON_LABELS,
  REPORT_REASON_SEVERITY,
} from "@/modules/community/moderation-labels";
import type {
  ModerationCaseRecord,
  ModerationDecision,
} from "@/modules/community/moderation-hub";

const initialState: ModerationActionState = { status: "idle" };

const decisionOptions: Array<{
  value: ModerationDecision;
  title: string;
  description: string;
  shortcut: string;
}> = [
  {
    value: "hide",
    title: "Ocultar contenido",
    description: "Deja de mostrarse en la galería. Se puede restaurar después.",
    shortcut: "1",
  },
  {
    value: "remove",
    title: "Eliminar contenido",
    description: "Retiro por infracción grave. Queda registrado en la bitácora.",
    shortcut: "2",
  },
  {
    value: "dismiss",
    title: "Descartar caso",
    description: "No infringe las reglas. El contenido permanece visible.",
    shortcut: "3",
  },
];

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Mexico_City",
});

export function CaseReviewPanel({
  caseData,
  onClose,
  onResolved,
}: {
  caseData: ModerationCaseRecord;
  onClose: () => void;
  onResolved: () => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [decision, setDecision] = useState<ModerationDecision>(caseData.suggestedDecision);
  const [note, setNote] = useState("");
  const lastClaimStamp = useRef<number | undefined>(undefined);
  const lastResolveStamp = useRef<number | undefined>(undefined);

  const [claimState, claimDispatch] = useActionState(
    claimModerationCaseAction,
    initialState,
  );
  const [resolveState, resolveAction, resolvePending] = useActionState(
    resolveModerationCaseAction,
    initialState,
  );

  const isUnassigned = caseData.status === "open";

  // Take the case as soon as the moderator opens it, if nobody has it yet.
  useEffect(() => {
    if (!isUnassigned) return;
    const formData = new FormData();
    formData.set("targetType", caseData.targetType);
    formData.set("targetId", caseData.targetId);
    startTransition(() => claimDispatch(formData));
  }, [isUnassigned, caseData.key, caseData.targetType, caseData.targetId, claimDispatch]);

  useEffect(() => {
    if (!claimState.timestamp) return;
    if (lastClaimStamp.current === claimState.timestamp) return;
    lastClaimStamp.current = claimState.timestamp;
    if (claimState.status === "error") {
      toast.error(claimState.message ?? "No pudimos tomar el caso.");
      onClose();
      return;
    }
    // Refresh so the queue shows the case as "En revisión" with this moderator.
    router.refresh();
  }, [claimState, onClose, router]);

  useEffect(() => {
    if (resolveState.status === "idle" || !resolveState.timestamp) return;
    if (lastResolveStamp.current === resolveState.timestamp) return;
    lastResolveStamp.current = resolveState.timestamp;
    if (resolveState.status === "success") {
      toast.success(resolveState.message ?? "Decisión registrada.");
      onResolved();
    } else {
      toast.error(resolveState.message ?? "No pudimos registrar la decisión.");
    }
  }, [resolveState, onResolved]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      formRef.current?.requestSubmit();
      return;
    }
    if (event.target instanceof HTMLTextAreaElement) return;
    const option = decisionOptions.find((item) => item.shortcut === event.key);
    if (option) {
      event.preventDefault();
      setDecision(option.value);
    }
  }

  const reasons = caseData.reasons;
  const visibleReports = caseData.reports.slice(0, 3);
  const hiddenReportCount = caseData.reports.length - visibleReports.length;

  return (
    <div className="moderation-case" onKeyDown={handleKeyDown}>
      <header className="quick-user-modal__head">
        <div>
          <h2>{caseData.targetType === "comment" ? "Comentario reportado" : "Proyecto reportado"}</h2>
          <p>
            <strong>{caseData.projectTitle}</strong>
            {caseData.cohortName ? ` · ${caseData.cohortName}` : ""}
          </p>
        </div>
        <button
          aria-label="Cerrar"
          className="quick-user-modal__close"
          onClick={onClose}
          type="button"
        >
          <X size={18} />
        </button>
      </header>

      <div className="moderation-case-summary">
        <div className="moderation-case-summary__badges">
          {reasons.map((reason) => (
            <StatusPill
              key={reason}
              tone={
                REPORT_REASON_SEVERITY[reason] === "high"
                  ? "alert"
                  : REPORT_REASON_SEVERITY[reason] === "medium"
                    ? "warm"
                    : "neutral"
              }
            >
              {REPORT_REASON_LABELS[reason]}
            </StatusPill>
          ))}
          <StatusPill tone="neutral">
            {caseData.reportCount} {caseData.reportCount === 1 ? "reporte" : "reportes"}
          </StatusPill>
        </div>

        {caseData.commentExcerpt ? (
          <blockquote className="moderation-excerpt">“{caseData.commentExcerpt}”</blockquote>
        ) : null}

        <dl className="moderation-case-meta">
          <div>
            <dt>Autor</dt>
            <dd>{caseData.authorName}</dd>
          </div>
          <div>
            <dt>Primer reporte</dt>
            <dd>{dateFormatter.format(caseData.openedAt)}</dd>
          </div>
        </dl>

        <ul className="moderation-report-list">
          {visibleReports.map((report) => (
            <li key={report.id}>
              <span>
                <strong>{report.reporterName}</strong> · {REPORT_REASON_LABELS[report.reason]}
              </span>
              {report.details ? <p>“{report.details}”</p> : null}
            </li>
          ))}
          {hiddenReportCount > 0 ? (
            <li className="moderation-report-list__more">
              y {hiddenReportCount} reporte{hiddenReportCount === 1 ? "" : "s"} más
            </li>
          ) : null}
        </ul>

        <Link
          className="text-link moderation-case-link"
          href={`/galeria/${caseData.submissionId}`}
          target="_blank"
        >
          Abrir en la galería <ExternalLink size={14} />
        </Link>
      </div>

      <form action={resolveAction} className="quick-user-modal__form" ref={formRef}>
        <input name="targetType" type="hidden" value={caseData.targetType} />
        <input name="targetId" type="hidden" value={caseData.targetId} />
        <input name="decision" type="hidden" value={decision} />

        <div aria-label="Decisión de moderación" className="mentoring-picker-list" role="radiogroup">
          {decisionOptions.map((option) => {
            const selected = decision === option.value;
            const suggested = caseData.suggestedDecision === option.value;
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
                  {option.value === "hide" ? (
                    <EyeOff size={15} />
                  ) : option.value === "remove" ? (
                    <Trash2 size={15} />
                  ) : (
                    <ShieldCheck size={15} />
                  )}
                </span>
                <span className="mentoring-picker-option__meta">
                  <strong>
                    {option.title}
                    {suggested ? <span className="moderation-suggested"> · Sugerido</span> : null}
                  </strong>
                  <small>{option.description}</small>
                </span>
                <span aria-hidden="true" className="moderation-shortcut">
                  {option.shortcut}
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
            placeholder="Ej. Contiene correo personal visible en capturas…"
            rows={2}
            value={note}
          />
        </label>

        <div className="moderation-templates" aria-label="Plantillas de nota">
          {NOTE_TEMPLATES[decision].map((template) => (
            <button
              className="moderation-template"
              key={template}
              onClick={() => setNote(template)}
              type="button"
            >
              {template}
            </button>
          ))}
        </div>

        <footer className="quick-user-modal__foot">
          <span className="moderation-keyhint">Ctrl/⌘ + Enter para confirmar</span>
          <button
            className="button button--ghost quick-user-modal__btn"
            disabled={resolvePending}
            onClick={onClose}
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
  );
}
