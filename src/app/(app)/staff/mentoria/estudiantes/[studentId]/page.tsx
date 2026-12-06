import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { BackLink } from "@/components/back-link";
import { ArrowRight, Clock, User } from "@/components/icons";
import { LearnerSkillProfile } from "@/components/skills/learner-skill-profile";
import { Avatar, ProgressBar, StatusPill } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { getMenteeDetail, type MenteeAttentionReason } from "@/modules/mentoring/service";
import { getSkillProfile } from "@/modules/skills/service";
import { AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";
import { AssignmentQuickActions } from "../../assignment-quick-actions";
import { MenteeNotesPanel } from "./mentee-notes-panel";
import { MenteeReviewPanel } from "./mentee-review-panel";

const uuidSchema = z.string().uuid();

const attentionLabels: Record<MenteeAttentionReason, string> = {
  needs_review: "Revisión pendiente",
  evaluation_failed: "Evaluación fallida",
  overdue_followup: "Seguimiento vencido",
  inactive: "Inactivo (+7 días)",
  no_activity: "Sin actividad",
};

const eventTypeLabels = {
  lesson: "Lección",
  submission: "Entrega",
  evaluation: "Evaluación",
  intervention: "Nota",
} as const;

function formatDate(date: Date | null): string {
  if (!date) return "Sin registro";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(date);
}

export default async function MenteeDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const { studentId } = await params;
  if (!uuidSchema.safeParse(studentId).success) notFound();

  const organizationId = await resolveDefaultOrganizationId();
  let detail;
  try {
    detail = await getMenteeDetail(session.user.id, organizationId, studentId);
  } catch (error) {
    if (error instanceof ResourceNotFoundError) notFound();
    if (error instanceof AuthorizationDeniedError) redirect("/staff/mentoria");
    throw error;
  }

  const { student, assignment, signals, reviewable, notes, events, availableMentors } = detail;
  // Loaded only after getMenteeDetail authorized this viewer for this student.
  const skillProfile = await getSkillProfile(student.id);
  const primaryReason = signals.attentionReasons[0];

  const mentorChoices = availableMentors.map((mentor) => ({
    id: mentor.id,
    name: mentor.name,
    email: mentor.email,
    activeMentees: mentor.activeMentees,
  }));

  return (
    <div className="app-content app-content--wide admin-user-detail mentee-detail-page">
      <BackLink href="/staff/mentoria">Volver a mentoría</BackLink>

      <header className="admin-user-hero">
        <div className="admin-user-hero__identity">
          <Avatar
            color={signals.needsAttention ? "clay" : "green"}
            name={student.name}
            size="lg"
          />
          <div className="admin-user-hero__meta">
            <h1>{student.name}</h1>
            <a className="admin-user-hero__email" href={`mailto:${student.email}`}>
              {student.email}
            </a>
            <div className="admin-user-hero__badges">
              <StatusPill tone={signals.needsAttention ? "warm" : "good"}>
                {primaryReason ? attentionLabels[primaryReason] : "Activo"}
              </StatusPill>
              <StatusPill tone="neutral">
                {assignment?.cohortName ?? "Autodidacta"}
              </StatusPill>
              {assignment ? (
                <StatusPill tone="neutral">Mentor: {assignment.mentorName}</StatusPill>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mentee-detail-hero__right">
          <div className="admin-user-hero__stats">
            <div className="admin-user-hero__stat">
              <span>Avance</span>
              <strong>{signals.percent}%</strong>
            </div>
            <div className="admin-user-hero__stat">
              <span>Semana actual</span>
              <strong>Semana {signals.currentWeekNumber}</strong>
            </div>
            <div className="admin-user-hero__stat">
              <span>Entregas</span>
              <strong>{signals.submittedProjectsCount}</strong>
            </div>
            <div className="admin-user-hero__stat">
              <span>Seguimientos</span>
              <strong>{signals.openFollowUpCount}</strong>
            </div>
          </div>

          {detail.canReassignOrEnd && assignment ? (
            <div className="mentee-detail-hero__actions">
              <AssignmentQuickActions
                assignmentId={assignment.id}
                cohortName={assignment.cohortName}
                currentMentorId={assignment.mentorId}
                mentors={mentorChoices}
                mode={assignment.mode}
                studentEmail={student.email}
                studentName={student.name}
                variant="button"
              />
            </div>
          ) : null}
        </div>
      </header>

      <div className="admin-user-workspace">
        <div className="admin-user-column">
          <section className="admin-user-card">
            <div className="admin-user-card__head">
              <div>
                <p className="eyebrow">Progreso curricular</p>
                <h2>
                  {signals.completedLessons} de {signals.totalLessons} lecciones requeridas
                </h2>
              </div>
              <small className="mentoring-muted">
                Última actividad: {formatDate(signals.lastActivityAt)}
              </small>
            </div>
            <ProgressBar
              label={`Semana ${signals.currentWeekNumber} · ${signals.percent}% completado`}
              value={signals.percent}
            />
            {signals.attentionReasons.length ? (
              <ul className="cohort-roster__signals mentee-detail__signals">
                {signals.attentionReasons.map((reason) => (
                  <li key={reason}>{attentionLabels[reason]}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="admin-user-card">
            <div className="admin-user-card__head">
              <div>
                <p className="eyebrow">Diagnóstico de habilidades</p>
                <h2>{skillProfile.final ? "Mapa de habilidades: inicio y cierre" : "Mapa de habilidades al inicio"}</h2>
              </div>
            </div>
            <LearnerSkillProfile profile={skillProfile} />
          </section>

          <MenteeReviewPanel
            studentId={student.id}
            submissions={reviewable.map((item) => ({
              ...item,
              submittedAt: item.submittedAt.toISOString(),
            }))}
          />

          <section className="admin-user-card">
            <div className="admin-user-card__head">
              <div>
                <p className="eyebrow">Evidencia reciente</p>
                <h2>Línea de tiempo</h2>
              </div>
              <Clock />
            </div>
            {events.length ? (
              <div className="mentee-timeline">
                {events.slice(0, 25).map((event) => (
                  <div className="mentee-timeline__row" key={`${event.type}-${event.id}`}>
                    <StatusPill tone={event.type === "intervention" ? "warm" : "neutral"}>
                      {eventTypeLabels[event.type]}
                    </StatusPill>
                    <div className="mentee-timeline__content">
                      <strong>{event.title}</strong>
                      <small>
                        {event.detail} ·{" "}
                        {new Intl.DateTimeFormat("es-MX", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(event.occurredAt)}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="admin-user-detail__empty">
                No hay actividad registrada todavía para este estudiante.
              </p>
            )}
          </section>
        </div>

        <div className="admin-user-column">
          <MenteeNotesPanel
            notes={notes.map((note) => ({
              id: note.id,
              authorName: note.authorName,
              category: note.category,
              note: note.note,
              followUpAt: note.followUpAt?.toISOString() ?? null,
              overdue: note.overdue,
              resolvedAt: note.resolvedAt?.toISOString() ?? null,
              createdAt: note.createdAt.toISOString(),
            }))}
            studentId={student.id}
          />

          <aside className="admin-user-card mentee-context-card">
            <div className="admin-user-card__head">
              <div>
                <p className="eyebrow">Contexto</p>
                <h2>Acompañamiento</h2>
              </div>
              <User />
            </div>
            <dl className="mentee-context-list">
              <div>
                <dt>Modalidad</dt>
                <dd>{assignment?.cohortName ?? "Autodidacta"}</dd>
              </div>
              <div>
                <dt>Mentor actual</dt>
                <dd>{assignment ? assignment.mentorName : "Sin mentor directo"}</dd>
              </div>
              <div>
                <dt>Asignado el</dt>
                <dd>{assignment ? formatDate(assignment.assignedAt) : "—"}</dd>
              </div>
              <div>
                <dt>Inscripción</dt>
                <dd>{formatDate(student.enrolledAt)}</dd>
              </div>
            </dl>
            <div className="mentee-context-card__links">
              {assignment?.cohortId ? (
                <Link
                  className="text-link"
                  href={`/staff/cohortes/${assignment.cohortId}/estudiantes/${student.id}`}
                >
                  Abrir vista de cohorte <ArrowRight />
                </Link>
              ) : null}
              {detail.canManageAll ? (
                <Link className="text-link" href={`/admin/usuarios/${student.id}`}>
                  Ver ficha de usuario <ArrowRight />
                </Link>
              ) : null}
            </div>
            <p className="mentee-context-card__disclaimer">
              Las señales de actividad aportan contexto; las decisiones de acompañamiento siempre
              son humanas.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
