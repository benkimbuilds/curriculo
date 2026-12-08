import Link from "next/link";
import { Lock, Mail } from "lucide-react";

import { ActivityHeatmap } from "@/components/activity-heatmap";
import { AccountMenu } from "@/components/auth/account-menu";
import { CountPill } from "@/components/count-pill";
import { SkillMapCard } from "@/components/skills/skill-map-card";
import { ArrowRight, Check, Clock, GitBranch } from "@/components/icons";
import { Avatar, ProgressBar } from "@/components/ui";
import { formatInvestedTime, getStudentActivitySummary } from "@/app/(app)/programa/student-activity";
import { getStudentProgressSummary, isLessonComplete, isProjectComplete, loadStudentContext } from "@/app/(app)/programa/student-data";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { listDirectMentors } from "@/modules/mentoring/service";
import { getDiagnosticState } from "@/modules/skills/service";

export default async function DashboardPage() {
  const [context, organizationId] = await Promise.all([
    loadStudentContext("/dashboard"),
    resolveDefaultOrganizationId(),
  ]);
  const [directMentors, diagnostic] = await Promise.all([
    listDirectMentors(organizationId, context.user.id),
    getDiagnosticState({ userId: context.user.id, programCompleted: context.enrollment.status === "completed" }),
  ]);
  const { baseline: skillBaseline, final: skillFinal } = diagnostic.profile;
  // Team accounts with learning access may not have taken the diagnostic.
  const skillMap = skillBaseline ? (
    <SkillMapCard
      baseline={skillBaseline.results}
      final={skillFinal?.results}
      finalOpen={diagnostic.openPhase === "final"}
    />
  ) : null;
  // During the program the map is a reference below the day-to-day cards; once
  // the program is completed it is the news, so it leads the column.
  const skillMapLeads = Boolean(skillFinal) || diagnostic.openPhase === "final";
  const summary = getStudentProgressSummary(context);
  const activity = getStudentActivitySummary(context, { weeks: 20 });
  const currentWeek = summary.currentWeek ?? context.weeks[0];
  const currentLesson = summary.currentLesson ?? currentWeek.modules[0]?.lessons[0];
  const currentWeekLessons = currentWeek.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.required);
  const completedInWeek = currentWeekLessons.filter((lesson) => isLessonComplete(summary.lessonState.get(lesson.id))).length;
  const currentWeekPercent = currentWeekLessons.length
    ? Math.round((completedInWeek / currentWeekLessons.length) * 100)
    : null;
  const latestSubmission = context.submissions
    .filter(({ projectId }) => projectId === currentWeek.project.id)
    .sort((left, right) => right.attempt - left.attempt)[0];
  const canSubmitWeeklyProject =
    Boolean(latestSubmission) ||
    (currentWeekLessons.length > 0 && completedInWeek >= currentWeekLessons.length);
  const firstName = context.user.name.trim().split(/\s+/)[0] || context.user.name;
  const today = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Mexico_City",
  }).format(new Date());
  const currentSchedule = context.schedules.find(({ weekId }) => weekId === currentWeek.id);
  const passedProjectIds = new Set(
    context.submissions.filter(({ status }) => isProjectComplete(status)).map(({ projectId }) => projectId),
  );
  const submittedProjectIds = new Set(context.submissions.map(({ projectId }) => projectId));

  const weekRows = context.weeks.map((week) => {
    const lessons = week.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.required);
    const completeCount = lessons.filter((lesson) => isLessonComplete(summary.lessonState.get(lesson.id))).length;
    const projectDone = passedProjectIds.has(week.project.id) || submittedProjectIds.has(week.project.id);
    const percent = lessons.length ? Math.round((completeCount / lessons.length) * 100) : 0;
    const isCurrent = week.week === currentWeek.week;
    const isComplete = completeCount === lessons.length && passedProjectIds.has(week.project.id);
    return { week, lessons, completeCount, projectDone, percent, isCurrent, isComplete };
  });

  const focusWeeks = (() => {
    const currentIndex = weekRows.findIndex((row) => row.isCurrent);
    const start = Math.max(0, currentIndex - 1);
    return weekRows.slice(start, start + 4);
  })();

  return (
      <div className="app-content app-content--wide dashboard-page">
        <header className="dashboard-greeting">
          <p className="eyebrow">{today}</p>
          <div className="dashboard-greeting__row">
            <h1>Hola, {firstName}</h1>
            <div className="dashboard-greeting__account">
              <AccountMenu />
            </div>
          </div>
        </header>

        <div className="dashboard-home">
          <div className="dashboard-home__main">
            {currentLesson ? (
              <section className="continue-banner continue-banner--compact">
                <div className="continue-banner__copy">
                  <div className="card-kicker">
                    <span>SEMANA {currentWeek.week}</span>
                    {currentWeekPercent !== null ? <CountPill>{currentWeekPercent}%</CountPill> : null}
                  </div>
                  <h2>{currentLesson.title}</h2>
                  <p>{currentLesson.summary}</p>
                  <ProgressBar
                    label={`${completedInWeek} de ${currentWeekLessons.length} lecciones completadas`}
                    value={currentWeekLessons.length ? Math.round((completedInWeek / currentWeekLessons.length) * 100) : 0}
                  />
                </div>
                <Link
                  className="button button--primary continue-banner__cta"
                  href={`/programa/semana/${currentWeek.week}/leccion/${currentLesson.id}`}
                >
                  Continuar <ArrowRight />
                </Link>
              </section>
            ) : null}

          <section className="panel dashboard-home__courses">
            <div className="panel__header">
              <div>
                <h2>Siguientes lecciones</h2>
              </div>
              <Link className="text-link" href="/programa">
                Ver mapa <ArrowRight />
              </Link>
            </div>

            <div className="course-progress-list">
              {focusWeeks.map(({ week, lessons, completeCount, percent, isCurrent, isComplete }) => (
                <Link
                  className={`course-progress-row${isCurrent ? " is-current" : ""}${isComplete ? " is-complete" : ""}`}
                  href={`/programa/semana/${week.week}`}
                  key={week.id}
                >
                  <span className="course-progress-row__mark">{String(week.week).padStart(2, "0")}</span>
                  <div className="course-progress-row__body">
                    <div className="course-progress-row__top">
                      <strong>{week.title}</strong>
                      <span
                        className={`program-week-card__status${
                          isComplete ? " is-complete" : isCurrent ? " is-current" : " is-available"
                        }`}
                      >
                        {isComplete ? "Completada" : isCurrent ? "En curso" : "Disponible"}
                      </span>
                    </div>
                    <div className="course-progress-row__meta">
                      <span>
                        <Clock /> {Math.round(week.estimatedMinutes / 60)} h estimadas
                      </span>
                      <span>
                        <Check /> {completeCount}/{lessons.length} lecciones
                      </span>
                    </div>
                    <ProgressBar value={percent} />
                  </div>
                </Link>
              ))}
            </div>
          </section>
          </div>

          <aside className="dashboard-home__progress">
            {skillMapLeads ? skillMap : null}
            <ActivityHeatmap activity={activity} compact />

            <aside className={`dashboard-project-strip${canSubmitWeeklyProject ? "" : " is-locked"}`}>
              <div>
                <p className="eyebrow">Proyecto semanal</p>
                <strong>{currentWeek.project.title}</strong>
                <span>
                  {canSubmitWeeklyProject ? (
                    <>
                      <GitBranch /> {latestSubmission ? `Intento ${latestSubmission.attempt}` : "Listo para entregar"}
                    </>
                  ) : (
                    <>
                      <Lock aria-hidden="true" size={13} /> Completa las lecciones requeridas ({completedInWeek}/
                      {currentWeekLessons.length})
                    </>
                  )}
                </span>
              </div>
              {canSubmitWeeklyProject ? (
                <Link className="button button--secondary" href={`/proyectos/${currentWeek.week}/entrega`}>
                  {latestSubmission ? "Ver entrega" : "Entregar"} <ArrowRight />
                </Link>
              ) : (
                <button
                  aria-label="Proyecto bloqueado hasta completar las lecciones requeridas"
                  className="button button--secondary"
                  disabled
                  type="button"
                >
                  <Lock aria-hidden="true" size={14} /> Bloqueado
                </button>
              )}
            </aside>

            <div className="progress-tiles">
              <article className="progress-tile">
                <p>Avance del programa</p>
                <strong>{summary.percent}%</strong>
                <ProgressBar value={summary.percent} />
              </article>
              <article className="progress-tile">
                <p>Tiempo invertido</p>
                <strong>{formatInvestedTime(activity.totalMinutes)}</strong>
                <small>
                  {summary.completedLessons} lecciones · {summary.passedProjects} proyectos
                </small>
              </article>
            </div>

            {skillMapLeads ? null : skillMap}

            {directMentors.length ? (
              <section className="panel dashboard-mentor-card">
                <p className="eyebrow">Acompañamiento</p>
                <h2>{directMentors.length === 1 ? "Tu mentor" : "Tus mentores"}</h2>
                <div className="dashboard-mentor-list">
                  {directMentors.map((mentor) => (
                    <div className="dashboard-mentor-row" key={mentor.id}>
                      <Avatar color="green" name={mentor.name} size="sm" />
                      <div className="dashboard-mentor-row__meta">
                        <strong>{mentor.name}</strong>
                        <small>{mentor.email}</small>
                      </div>
                      <a
                        aria-label={`Escribir a ${mentor.name}`}
                        className="button button--ghost dashboard-mentor-row__cta"
                        href={`mailto:${mentor.email}`}
                      >
                        <Mail aria-hidden="true" size={14} />
                        Contactar
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        </div>

        {currentSchedule?.dueAt || context.announcements.length ? (
          <div className="dashboard-grid">
            {currentSchedule?.dueAt ? (
              <section className="panel">
                <p className="eyebrow">Calendario de cohorte</p>
                <h2>Entrega de la semana {currentWeek.week}</h2>
                <p>
                  {new Intl.DateTimeFormat("es-MX", {
                    dateStyle: "full",
                    timeStyle: "short",
                    timeZone: "America/Mexico_City",
                  }).format(currentSchedule.dueAt)}
                </p>
              </section>
            ) : null}
            {context.announcements.length ? (
              <section className="panel">
                <p className="eyebrow">Avisos</p>
                <div className="attention-list">
                  {context.announcements.slice(0, 3).map((announcement) => (
                    <article key={announcement.id}>
                      <strong>{announcement.title}</strong>
                      <p>{announcement.body}</p>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
  );
}
