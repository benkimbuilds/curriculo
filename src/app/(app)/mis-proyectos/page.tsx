import Link from "next/link";

import { ArrowRight, ExternalLink, Folder } from "@/components/icons";
import { StatusPill } from "@/components/ui";
import { isSnapshotGalleryPublished } from "@/modules/community/db-community";
import { loadStudentContext } from "@/app/(app)/programa/student-data";

function statusLabel(status: string) {
  switch (status) {
    case "passed":
      return { tone: "good" as const, label: "Aprobado" };
    case "needs_revision":
      return { tone: "warm" as const, label: "Necesita revisión" };
    case "evaluating":
      return { tone: "info" as const, label: "En evaluación" };
    case "submitted":
      return { tone: "neutral" as const, label: "Enviado" };
    default:
      return { tone: "neutral" as const, label: status.replaceAll("_", " ") };
  }
}

export default async function MyProjectsPage() {
  const context = await loadStudentContext("/mis-proyectos");
  const weekByProject = new Map(
    context.weeks.map((week) => [week.project.id, { week: week.week, title: week.project.title, summary: week.project.summary }]),
  );

  const latestByProject = new Map<string, (typeof context.submissions)[number]>();
  for (const submission of [...context.submissions].sort((left, right) => right.attempt - left.attempt)) {
    if (!latestByProject.has(submission.projectId)) {
      latestByProject.set(submission.projectId, submission);
    }
  }

  const projects = [...latestByProject.values()].sort((left, right) => {
    const leftWeek = weekByProject.get(left.projectId)?.week ?? 99;
    const rightWeek = weekByProject.get(right.projectId)?.week ?? 99;
    return leftWeek - rightWeek;
  });

  return (
    <div className="app-content app-content--wide my-projects-page">
      <header className="my-projects-hero">
        <div>
          <p className="eyebrow">Tu portafolio</p>
          <h1>Mis proyectos</h1>
          <p>
            Aquí viven tus entregas. Prepara capturas y color, y decide cuáles quieres compartir en Comunidad.
            Por defecto no se publican en la galería.
          </p>
        </div>
        <Folder />
      </header>

      {projects.length === 0 ? (
        <section className="my-projects-empty" aria-label="Sin entregas">
          <h2>Todavía no hay entregas</h2>
          <p>Cuando envíes un proyecto desde tu programa, aparecerá aquí para que prepares su presentación.</p>
          <Link className="button button--primary" href="/programa">
            Ir a mi programa <ArrowRight />
          </Link>
        </section>
      ) : (
        <section className="my-projects-list" aria-label="Tus proyectos">
          {projects.map((submission) => {
            const meta = weekByProject.get(submission.projectId);
            const snapshot =
              submission.snapshot && typeof submission.snapshot === "object" && !Array.isArray(submission.snapshot)
                ? (submission.snapshot as Record<string, unknown>)
                : {};
            const published = isSnapshotGalleryPublished(snapshot);
            const status = statusLabel(submission.status);
            const mediaCount = Array.isArray(snapshot.media)
              ? snapshot.media.length
              : Array.isArray(snapshot.screenshots)
                ? snapshot.screenshots.length
                : 0;

            return (
              <article className="panel my-projects-card" key={submission.id}>
                <div className="my-projects-card__copy">
                  <div className="my-projects-card__meta">
                    <p className="eyebrow">Semana {meta?.week ?? "—"}</p>
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                    <StatusPill tone={published ? "good" : "neutral"}>
                      {published ? "En Comunidad" : "Privado"}
                    </StatusPill>
                  </div>
                  <h2>{meta?.title ?? submission.projectId}</h2>
                  <p>{meta?.summary ?? "Proyecto del programa"}</p>
                  <p className="my-projects-card__stats">
                    Intento {submission.attempt}
                    <span aria-hidden="true">·</span>
                    {mediaCount} {mediaCount === 1 ? "captura" : "capturas"}
                    {typeof snapshot.brandColor === "string" ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="my-projects-card__swatch" style={{ background: snapshot.brandColor }} />
                        {snapshot.brandColor}
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="my-projects-card__actions">
                  <Link className="button button--primary" href={`/mis-proyectos/${submission.id}`}>
                    Editar presentación <ArrowRight />
                  </Link>
                  <Link className="button button--ghost" href={`/proyectos/${meta?.week ?? 1}/entrega`}>
                    Ver entrega
                  </Link>
                  {published ? (
                    <Link className="text-link" href={`/galeria/${submission.id}`}>
                      Ver en Comunidad <ExternalLink />
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
