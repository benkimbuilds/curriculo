"use client";

import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  ExternalLink,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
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
  label: string;
  description: string;
  shortcut: string;
}> = [
  {
    value: "hide",
    label: "Ocultar",
    description: "Deja de mostrarse en la galería. Se puede restaurar después.",
    shortcut: "1",
  },
  {
    value: "remove",
    label: "Eliminar",
    description: "Retiro por infracción grave. Queda registrado en la bitácora.",
    shortcut: "2",
  },
  {
    value: "dismiss",
    label: "Descartar",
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
  caseIndex,
  totalCases,
  onClose,
  onPrev,
  onNext,
  onResolved,
}: {
  caseData: ModerationCaseRecord;
  caseIndex: number;
  totalCases: number;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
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
    if (event.key === "ArrowLeft" && onPrev) {
      event.preventDefault();
      onPrev();
      return;
    }
    if (event.key === "ArrowRight" && onNext) {
      event.preventDefault();
      onNext();
      return;
    }
    const option = decisionOptions.find((item) => item.shortcut === event.key);
    if (option) {
      event.preventDefault();
      setDecision(option.value);
    }
  }

  const reasons = caseData.reasons;
  const visibleReports = caseData.reports.slice(0, 3);
  const hiddenReportCount = caseData.reports.length - visibleReports.length;
  const activeOption =
    decisionOptions.find((item) => item.value === decision) ?? decisionOptions[0];

  return (
    <div className="moderation-case" onKeyDown={handleKeyDown}>
      <header className="quick-user-modal__header">
        <div className="quick-user-modal__title">
          <div className="quick-user-modal__heading-row">
            <h2>{caseData.projectTitle}</h2>
            <span className="quick-user-modal__pill">
              {caseData.targetType === "comment" ? "Comentario" : "Proyecto"}
            </span>
          </div>
          <p className="quick-user-modal__subtitle">
            por {caseData.authorName}
            {caseData.cohortName ? ` · ${caseData.cohortName}` : ""} ·{" "}
            {dateFormatter.format(caseData.openedAt)}
          </p>
        </div>
        <div className="moderation-case__header-actions">
          <div aria-label="Navegar entre casos" className="moderation-case__nav">
            <button
              aria-label="Caso anterior"
              className="moderation-case__nav-btn"
              disabled={!onPrev}
              onClick={onPrev}
              type="button"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="moderation-case__nav-count">
              {caseIndex + 1} / {totalCases}
            </span>
            <button
              aria-label="Siguiente caso"
              className="moderation-case__nav-btn"
              disabled={!onNext}
              onClick={onNext}
              type="button"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            aria-label="Cerrar"
            className="quick-user-modal__close"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      <form
        action={resolveAction}
        className="moderation-case__form"
        ref={formRef}
      >
        <input name="targetType" type="hidden" value={caseData.targetType} />
        <input name="targetId" type="hidden" value={caseData.targetId} />
        <input name="decision" type="hidden" value={decision} />

        <div className="moderation-case__body">
          <section aria-label="Detalle del reporte" className="moderation-case-summary">
            <div className="moderation-case-summary__top">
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
              <Link
                className="text-link moderation-case-link"
                href={`/galeria/${caseData.submissionId}`}
                target="_blank"
              >
                Ver en galería <ExternalLink size={13} />
              </Link>
            </div>

            {caseData.commentExcerpt ? (
              <blockquote className="moderation-excerpt">“{caseData.commentExcerpt}”</blockquote>
            ) : null}

            <ul className="moderation-report-list">
              {visibleReports.map((report) => (
                <li key={report.id}>
                  <div className="moderation-report-list__meta">
                    <strong>{report.reporterName}</strong>
                    <span>{REPORT_REASON_LABELS[report.reason]}</span>
                  </div>
                  {report.details ? (
                    <p className="moderation-report-list__quote">“{report.details}”</p>
                  ) : (
                    <p className="moderation-report-list__empty">Sin comentario adicional.</p>
                  )}
                </li>
              ))}
              {hiddenReportCount > 0 ? (
                <li className="moderation-report-list__more">
                  y {hiddenReportCount} reporte{hiddenReportCount === 1 ? "" : "s"} más
                </li>
              ) : null}
            </ul>
          </section>

          <div className="moderation-decision-block">
            <div className="moderation-decision-block__head">
              <span className="moderation-decision-block__label">Acción</span>
              {caseData.suggestedDecision === decision ? (
                <span className="moderation-suggested">Sugerida</span>
              ) : null}
            </div>
            <div
              aria-label="Decisión de moderación"
              className="moderation-decision-bar"
              role="radiogroup"
            >
              {decisionOptions.map((option) => {
                const selected = decision === option.value;
                return (
                  <button
                    aria-checked={selected}
                    className={`moderation-decision-btn${selected ? " is-selected" : ""}${option.value === "remove" ? " is-danger" : ""}`}
                    key={option.value}
                    onClick={() => setDecision(option.value)}
                    role="radio"
                    type="button"
                  >
                    {option.value === "hide" ? (
                      <EyeOff size={14} />
                    ) : option.value === "remove" ? (
                      <Trash2 size={14} />
                    ) : (
                      <ShieldCheck size={14} />
                    )}
                    <span>{option.label}</span>
                    <kbd className="moderation-shortcut">{option.shortcut}</kbd>
                  </button>
                );
              })}
            </div>
            <p className="moderation-decision-block__hint">{activeOption.description}</p>
          </div>

          <label className="moderation-note-field">
            <span>Nota interna (bitácora)</span>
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
        </div>

        <footer className="quick-user-modal__footer">
          <span className="moderation-keyhint">Ctrl/⌘ + Enter</span>
          <div className="quick-user-modal__footer-actions">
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
              {resolvePending ? "Guardando…" : "Confirmar"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
