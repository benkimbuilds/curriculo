"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { ArrowRight } from "@/components/icons";
// Types only: the question bank with its answer key must stay out of this bundle.
import type { DiagnosticAnswers, PublicDiagnosticQuestion, SkillCategory, SkillId } from "@/modules/skills/types";

import { completeDiagnosticAction, saveDiagnosticAnswersAction } from "./actions";

export interface DiagnosticFlowSkill {
  id: SkillId;
  category: SkillCategory;
  categoryLabel: string;
  label: string;
  description: string;
}

const INTRO = -1;

function isAsked(question: PublicDiagnosticQuestion, answers: DiagnosticAnswers): boolean {
  return !question.requires || question.requires.optionIds.includes(answers[question.requires.questionId] ?? "");
}

/** Renders `code` spans written with backticks in prompts and options. */
function RichText({ text }: { text: string }) {
  return text.split("`").map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part));
}

export function DiagnosticFlow({
  firstName,
  phase,
  questions,
  skills,
  initialAnswers,
  unsureOptionId,
}: {
  firstName: string;
  phase: "baseline" | "final";
  questions: readonly PublicDiagnosticQuestion[];
  skills: readonly DiagnosticFlowSkill[];
  initialAnswers: DiagnosticAnswers;
  unsureOptionId: string;
}) {
  const router = useRouter();
  const questionsBySkill = useMemo(
    () => skills.map((skill) => questions.filter((question) => question.skillId === skill.id)),
    [questions, skills],
  );
  const pendingIn = (stepIndex: number, current: DiagnosticAnswers) =>
    questionsBySkill[stepIndex].filter((question) => isAsked(question, current) && !current[question.id]).length;
  const firstIncompleteStep = (current: DiagnosticAnswers) => {
    const index = skills.findIndex((_, stepIndex) => pendingIn(stepIndex, current) > 0);
    return index === -1 ? skills.length - 1 : index;
  };

  const [answers, setAnswers] = useState<DiagnosticAnswers>(initialAnswers);
  // Someone coming back to a saved attempt lands on the area they left.
  const [step, setStep] = useState(() =>
    Object.keys(initialAnswers).length > 0 ? firstIncompleteStep(initialAnswers) : INTRO,
  );
  const [error, setError] = useState<string | null>(null);
  const [completing, startCompleting] = useTransition();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // Each area is a new screen: jump to its top instead of animating the scroll.
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  function choose(question: PublicDiagnosticQuestion, optionId: string) {
    setError(null);
    setAnswers((current) => {
      const next: Record<string, string> = { ...current, [question.id]: optionId };
      // Answering "never" closes that skill's knowledge checks; forget their answers.
      for (const dependent of questions) {
        if (dependent.requires?.questionId === question.id && !isAsked(dependent, next)) delete next[dependent.id];
      }
      return next;
    });
  }

  function answersOf(asked: readonly PublicDiagnosticQuestion[]): Record<string, string> {
    return Object.fromEntries(
      asked.filter((question) => isAsked(question, answers) && answers[question.id]).map((question) => [question.id, answers[question.id]]),
    );
  }

  function goNext() {
    // Saved in the background: moving on never waits for the network, and the
    // last step sends every answer again, so a failed save loses nothing.
    saveDiagnosticAnswersAction(answersOf(questionsBySkill[step]))
      .then((result) => {
        if (result.status === "error") toast.error(result.message, { id: "diagnostic-save" });
      })
      .catch(() => {
        toast.error("No pudimos guardar tu avance. Revisa tu conexión.", { id: "diagnostic-save" });
      });
    setStep(step + 1);
  }

  function finish() {
    setError(null);
    startCompleting(async () => {
      try {
        const result = await completeDiagnosticAction(answersOf(questions));
        if (result.status === "error") {
          setError(result.message);
          return;
        }
        router.replace("/diagnostico/resultado");
      } catch {
        setError("No pudimos enviar tus respuestas. Revisa tu conexión e intenta de nuevo.");
      }
    });
  }

  if (step === INTRO) {
    const technicalCount = skills.filter(({ category }) => category === "technical").length;
    const minimumQuestions = questions.filter((question) => !question.requires).length;
    return (
      <section className="diagnostic-intro">
        <p className="eyebrow">{phase === "baseline" ? "Diagnóstico inicial" : "Diagnóstico final"}</p>
        <h1 ref={headingRef} tabIndex={-1}>
          {phase === "baseline"
            ? `${firstName ? `${firstName}, cuéntanos` : "Cuéntanos"} desde dónde empiezas`
            : "Terminaste el programa. Veamos cuánto creciste"}
        </h1>
        <p className="lede">
          {phase === "baseline"
            ? "Con tus respuestas dibujamos tu mapa de habilidades: el punto de partida contra el que vas a medir tu avance cuando termines el programa."
            : "Son las mismas preguntas que respondiste al empezar. Al terminar verás tu mapa de hoy sobre el de tu primer día."}
        </p>
        <ul className="diagnostic-facts">
          <li>
            <strong>{skills.length} áreas, unos 10 minutos.</strong> {technicalCount} habilidades técnicas y{" "}
            {skills.length - technicalCount} blandas, entre {minimumQuestions} y {questions.length} preguntas según tu
            experiencia.
          </li>
          {phase === "baseline" ? (
            <li>
              <strong>No es un examen.</strong> No cambia tu acceso al programa. Si algo no lo conoces, elige «Aún no
              lo sé»: adivinar solo hace menos útil tu mapa.
            </li>
          ) : (
            <li>
              <strong>Responde con lo que sabes hoy.</strong> Sin consultar material, para que la comparación con tu
              primer día sea justa.
            </li>
          )}
          <li>
            <strong>Puedes pausar.</strong> Tu avance se guarda al pasar de área y lo retomas donde lo dejaste.
          </li>
          <li>
            <strong>Es tuyo.</strong> Tu resultado lo ven solo tú y el equipo que te acompaña en el programa.
          </li>
        </ul>
        <button className="button button--primary button--large" onClick={() => setStep(0)} type="button">
          Empezar <ArrowRight />
        </button>
      </section>
    );
  }

  const skill = skills[step];
  const asked = questionsBySkill[step].filter((question) => isAsked(question, answers));
  const pending = pendingIn(step, answers);
  const isLastStep = step === skills.length - 1;

  return (
    <section aria-labelledby="diagnostic-step-title" className="diagnostic-step">
      <div className="diagnostic-progress">
        <span>
          Área {step + 1} de {skills.length}
        </span>
        <div
          aria-label="Avance del diagnóstico"
          aria-valuemax={skills.length}
          aria-valuemin={0}
          aria-valuenow={step}
          aria-valuetext={`${step} de ${skills.length} áreas respondidas`}
          className="diagnostic-progress__track"
          role="progressbar"
        >
          <span style={{ width: `${(step / skills.length) * 100}%` }} />
        </div>
      </div>

      <header className="diagnostic-step__header">
        <p className="eyebrow">{skill.categoryLabel}</p>
        <h1 id="diagnostic-step-title" ref={headingRef} tabIndex={-1}>
          {skill.label}
        </h1>
        <p>{skill.description}</p>
      </header>

      {asked.map((question) => (
        <fieldset
          aria-describedby={question.code ? `${question.id}-code` : undefined}
          className="diagnostic-question"
          key={question.id}
        >
          <legend>
            <RichText text={question.prompt} />
          </legend>
          {question.code ? (
            <pre id={`${question.id}-code`}>
              <code>{question.code}</code>
            </pre>
          ) : null}
          <div className="diagnostic-options">
            {question.options.map((option) => (
              <label
                className={`diagnostic-option${option.id === unsureOptionId ? " diagnostic-option--unsure" : ""}`}
                key={option.id}
              >
                <input
                  checked={answers[question.id] === option.id}
                  name={question.id}
                  onChange={() => choose(question, option.id)}
                  type="radio"
                  value={option.id}
                />
                <span>
                  <RichText text={option.label} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="diagnostic-actions">
        <button className="button button--ghost" disabled={completing} onClick={() => setStep(step - 1)} type="button">
          Anterior
        </button>
        <p aria-live="polite" className="diagnostic-actions__hint">
          {pending > 0 ? (pending === 1 ? "Falta 1 respuesta" : `Faltan ${pending} respuestas`) : ""}
        </p>
        {isLastStep ? (
          <button className="button button--primary" disabled={pending > 0 || completing} onClick={finish} type="button">
            {completing ? "Creando tu mapa…" : "Ver mi mapa de habilidades"}
          </button>
        ) : (
          <button className="button button--primary" disabled={pending > 0} onClick={goNext} type="button">
            Siguiente <ArrowRight />
          </button>
        )}
      </div>
    </section>
  );
}
