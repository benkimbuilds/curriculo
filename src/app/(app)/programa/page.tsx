import Link from "next/link";

import { CountPill } from "@/components/count-pill";
import { ArrowRight, Check, Clock, GitBranch } from "@/components/icons";
import { ProgressBar } from "@/components/ui";
import { listOdinDocuments } from "@/modules/curriculum/odin";
import { getStudentProgressSummary, isLessonComplete, loadStudentContext } from "./student-data";

const PIXEL_SLOT_COUNT = 28;
const PIXEL_SLOTS = Array.from({ length: PIXEL_SLOT_COUNT }, (_, index) => index);

export default async function ProgramPage() {
  const context = await loadStudentContext("/programa");
  const summary = getStudentProgressSummary(context);
  const submittedProjectIds = new Set(context.submissions.map(({ projectId }) => projectId));
  const odinCount = listOdinDocuments().length;

  return (
    <div className="app-content app-content--wide program-page">
      <header className="program-greeting">
        <p className="eyebrow">Tu mapa de aprendizaje</p>
        <div className="program-greeting__row">
          <h1>Mi programa</h1>
          <CountPill>{summary.percent}%</CountPill>
        </div>
        <p className="program-greeting__lede">
          Doce semanas para pasar de cero a construir aplicaciones web completas. Avanza a tu ritmo.
        </p>
      </header>

      <div className="program-toolbar">
        <div className="program-toolbar__stats">
          <div>
            <strong>{summary.completedLessons}</strong>
            <span>lecciones</span>
          </div>
          <div>
            <strong>{submittedProjectIds.size}</strong>
            <span>proyectos</span>
          </div>
          <ProgressBar value={summary.percent} />
        </div>
        <Link className="text-link" href="/programa/biblioteca">
          Currículo completo · {odinCount} <ArrowRight />
        </Link>
      </div>

      <section className="program-weeks" aria-label="Semanas del programa">
        <div className="program-weeks__list">
          {context.weeks.map((week) => {
            const current = week.week === summary.currentWeek?.week;
            const lessons = week.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.required);
            const completeCount = lessons.filter((lesson) => isLessonComplete(summary.lessonState.get(lesson.id))).length;
            const projectSubmitted = submittedProjectIds.has(week.project.id);
            const percent = lessons.length ? Math.round((completeCount / lessons.length) * 100) : 0;
            const complete = completeCount === lessons.length && projectSubmitted;
            const filledPixels = Math.round((percent / 100) * PIXEL_SLOT_COUNT);

            return (
              <Link
                className={`program-week-card${current ? " is-current" : ""}${complete ? " is-complete" : ""}`}
                href={`/programa/semana/${week.week}`}
                key={week.id}
              >
                <span className="program-week-card__mark">{String(week.week).padStart(2, "0")}</span>
                <div className="program-week-card__body">
                  <strong className="program-week-card__title">{week.title}</strong>
                  <div className="program-week-card__meta">
                    <span>
                      <Clock /> {completeCount}/{lessons.length} lecciones
                    </span>
                    <span>
                      <GitBranch /> {week.project.title}
                    </span>
                    {complete ? (
                      <span>
                        <Check /> Proyecto entregado
                      </span>
                    ) : null}
                  </div>
                </div>
                <span
                  className={`program-week-card__status${
                    complete ? " is-complete" : current ? " is-current" : " is-available"
                  }`}
                >
                  {complete ? "Completada" : current ? "En curso" : "Disponible"}
                </span>
                <span className="program-week-card__cta">
                  {current ? "Continuar" : "Abrir"} <ArrowRight />
                </span>
                <span aria-hidden="true" className="program-week-card__pixels">
                  {PIXEL_SLOTS.map((index) => (
                    <span
                      className={`program-week-card__pixel${index < filledPixels ? " is-filled" : ""}`}
                      key={index}
                    />
                  ))}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
