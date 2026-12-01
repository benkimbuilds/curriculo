import {
  NEXT_STEP_OPTIONS,
  RUBRIC_MARK_OPTIONS,
} from "@/components/community/review-labels";
import { submitStructuredFeedbackAction } from "@/modules/community/db-actions";
import type { PeerFeedback } from "@/modules/community/types";

import { StructuredReviews } from "./structured-reviews";

/**
 * Evaluación técnica con rúbrica reutilizable para revisión de entregables
 * (habilitada para mentores por entregable, separada de la vista pública/comunidad de proyectos).
 */
export function DeliverableRubricReview({
  submissionId,
  criteria,
  feedback,
  isOwner = false,
  hasReviewed = false,
}: {
  submissionId: string;
  criteria: readonly { id: string; title: string; description: string }[];
  feedback: readonly PeerFeedback[];
  isOwner?: boolean;
  hasReviewed?: boolean;
}) {
  const submitFeedback = submitStructuredFeedbackAction.bind(null, submissionId);

  return (
    <details className="project-detail__rubric">
      <summary>
        <span className="eyebrow">Opcional</span>
        <strong>Evaluación técnica con rúbrica</strong>
        <span className="project-detail__rubric-hint">
          Separada de Creo y de los comentarios
        </span>
      </summary>
      <div className="project-detail__rubric-body">
        {isOwner ? (
          <p className="feedback-intro">
            Estas son las selecciones técnicas de quienes revisaron tu entregable.
          </p>
        ) : hasReviewed ? (
          <p className="feedback-intro">
            Ya registraste una evaluación técnica para este intento.
          </p>
        ) : (
          <form action={submitFeedback} className="feedback-form">
            {criteria.map((criterion) => (
              <fieldset key={criterion.id}>
                <legend>{criterion.title}</legend>
                <p className="form-hint">{criterion.description}</p>
                <div className="choice-row">
                  {RUBRIC_MARK_OPTIONS.map(([value, label]) => (
                    <label className="choice-chip" key={value}>
                      <input
                        name={`criterion:${criterion.id}`}
                        required
                        type="radio"
                        value={value}
                      />{" "}
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <fieldset>
              <legend>Siguientes pasos concretos</legend>
              <div className="choice-row">
                {NEXT_STEP_OPTIONS.map(([value, label]) => (
                  <label className="choice-chip" key={value}>
                    <input name="nextSteps" type="checkbox" value={value} /> {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="button button--primary" type="submit">
              Enviar evaluación
            </button>
          </form>
        )}

        <StructuredReviews criteria={criteria} feedback={feedback} />
      </div>
    </details>
  );
}
