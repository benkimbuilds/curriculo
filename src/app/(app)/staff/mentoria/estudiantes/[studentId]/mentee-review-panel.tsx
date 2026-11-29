"use client";

import { ExternalLink } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";

import { StatusPill } from "@/components/ui";
import { reviewMenteeSubmissionAction, type MentoringActionState } from "@/modules/mentoring/actions";

export type SerializedReviewableSubmission = {
  submissionId: string;
  evaluationRunId: string;
  projectId: string;
  attempt: number;
  submissionStatus: string;
  evaluationStatus: string;
  repositoryUrl: string;
  deploymentUrl: string | null;
  submittedAt: string;
  evidence: Array<{ criterionId: string; passed: boolean | null; message: string }>;
};

const initialState: MentoringActionState = { status: "idle", message: "" };

const submissionStatusLabels: Record<string, string> = {
  draft: "Borrador",
  submitted: "Enviado",
  evaluating: "Evaluando",
  passed: "Aprobado",
  needs_revision: "Requiere cambios",
  withdrawn: "Retirado",
};

const evaluationStatusLabels: Record<string, string> = {
  queued: "En cola",
  running: "En curso",
  passed: "Aprobado",
  failed: "No aprobado",
  needs_review: "Revisión humana",
  error: "Error",
};

function ReviewCard({
  studentId,
  item,
}: {
  studentId: string;
  item: SerializedReviewableSubmission;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(reviewMenteeSubmissionAction, initialState);

  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      formRef.current?.reset();
    }
    if (state.status === "error") toast.error(state.message);
  }, [state]);

  const needsAction =
    item.evaluationStatus === "needs_review" ||
    item.evaluationStatus === "failed" ||
    item.evaluationStatus === "error";

  const statusTone =
    item.evaluationStatus === "passed"
      ? "good"
      : needsAction
        ? "warm"
        : "neutral";

  return (
    <article className={`mentee-review-card${needsAction ? " is-priority" : ""}`}>
      <div className="mentee-review-card__top">
        <div>
          <strong>
            {item.projectId} · intento {item.attempt}
          </strong>
          <small>
            Enviado el{" "}
            {new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(
              new Date(item.submittedAt),
            )}
            {" · "}
            {submissionStatusLabels[item.submissionStatus] ?? item.submissionStatus}
          </small>
        </div>
        <StatusPill tone={statusTone}>
          {evaluationStatusLabels[item.evaluationStatus] ?? item.evaluationStatus}
        </StatusPill>
      </div>

      <div className="mentee-review-card__links">
        <a href={item.repositoryUrl} rel="noreferrer" target="_blank">
          Repositorio <ExternalLink aria-hidden="true" size={13} />
        </a>
        {item.deploymentUrl ? (
          <a href={item.deploymentUrl} rel="noreferrer" target="_blank">
            Demo en vivo <ExternalLink aria-hidden="true" size={13} />
          </a>
        ) : null}
      </div>

      {item.evidence.length ? (
        <ul className="mentee-review-card__evidence">
          {item.evidence.map((entry) => (
            <li key={entry.criterionId}>
              <span>{entry.passed === true ? "✓" : entry.passed === false ? "✕" : "•"}</span>
              <span>
                <strong>{entry.criterionId}:</strong> {entry.message}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <form action={formAction} className="form-stack mentee-review-card__form" ref={formRef}>
        <input name="studentUserId" type="hidden" value={studentId} />
        <input name="evaluationRunId" type="hidden" value={item.evaluationRunId} />
        <div className="mentee-review-card__controls">
          <label>
            Decisión
            <select
              defaultValue={item.evaluationStatus === "passed" ? "passed" : "passed"}
              disabled={pending}
              name="outcome"
            >
              <option value="passed">Aprobar entrega</option>
              <option value="failed">Solicitar cambios</option>
            </select>
          </label>
        </div>
        <label>
          Retroalimentación y motivo
          <textarea
            disabled={pending}
            maxLength={1000}
            minLength={10}
            name="reason"
            placeholder="Describe qué se verificó o qué ajustes necesita el estudiante…"
            required
            rows={2}
          />
        </label>
        <button className="button button--primary" disabled={pending} type="submit">
          {pending ? "Guardando revisión…" : "Guardar revisión"}
        </button>
      </form>
    </article>
  );
}

export function MenteeReviewPanel({
  studentId,
  submissions,
}: {
  studentId: string;
  submissions: SerializedReviewableSubmission[];
}) {
  const pendingCount = submissions.filter(
    (item) =>
      item.evaluationStatus === "needs_review" ||
      item.evaluationStatus === "failed" ||
      item.evaluationStatus === "error",
  ).length;

  return (
    <section className="admin-user-card">
      <div className="admin-user-card__head">
        <div>
          <p className="eyebrow">Evaluaciones</p>
          <h2>Revisión de entregas</h2>
        </div>
        <StatusPill tone={pendingCount ? "warm" : "neutral"}>
          {pendingCount
            ? `${pendingCount} por atender`
            : `${submissions.length} ${submissions.length === 1 ? "entrega" : "entregas"}`}
        </StatusPill>
      </div>

      {submissions.length ? (
        <div className="mentee-review-list">
          {submissions.map((item) => (
            <ReviewCard item={item} key={item.evaluationRunId} studentId={studentId} />
          ))}
        </div>
      ) : (
        <p className="admin-user-detail__empty">
          Este estudiante todavía no tiene entregas con evaluación registrada.
        </p>
      )}
    </section>
  );
}
