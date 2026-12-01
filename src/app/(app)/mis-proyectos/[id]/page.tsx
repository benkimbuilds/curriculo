import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/back-link";
import { ExternalLink } from "@/components/icons";
import { StatusPill } from "@/components/ui";
import { isSnapshotGalleryPublished } from "@/modules/community/db-community";
import { loadStudentContext } from "@/app/(app)/programa/student-data";

import { PresentationForm } from "../presentation-form";

export default async function MyProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const context = await loadStudentContext(`/mis-proyectos/${id}`);
  const submission = context.submissions.find((item) => item.id === id);
  if (!submission) notFound();

  const week = context.weeks.find((item) => item.project.id === submission.projectId);
  const snapshot =
    submission.snapshot && typeof submission.snapshot === "object" && !Array.isArray(submission.snapshot)
      ? (submission.snapshot as Record<string, unknown>)
      : {};
  const published = isSnapshotGalleryPublished(snapshot);
  const canPublish = submission.status === "passed";
  const brandColor = typeof snapshot.brandColor === "string" ? snapshot.brandColor : "#4F357C";
  const rawMedia = Array.isArray(snapshot.media)
    ? snapshot.media
    : Array.isArray(snapshot.screenshots)
      ? snapshot.screenshots
      : [];
  const initialMedia = rawMedia.flatMap((entry) => {
    if (typeof entry === "string") {
      return [{ url: entry, device: "web" as const, caption: "" }];
    }
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (typeof record.url !== "string") return [];
    return [
      {
        url: record.url,
        device: record.device === "mobile" ? ("mobile" as const) : ("web" as const),
        caption: typeof record.caption === "string" ? record.caption : "",
      },
    ];
  });

  return (
    <div className="app-content app-content--wide my-projects-page">
      <BackLink href="/mis-proyectos">Volver a Mis proyectos</BackLink>

      <header className="my-projects-detail-hero">
        <div>
          <p className="eyebrow">Semana {week?.week ?? "—"} · Intento {submission.attempt}</p>
          <h1>{week?.project.title ?? "Tu proyecto"}</h1>
          <p>
            Prepara cómo se verá en Comunidad: color, capturas y si quieres publicarlo. La entrega técnica ya quedó
            guardada.
          </p>
          <div className="my-projects-detail-hero__meta">
            <StatusPill tone={canPublish ? "good" : "neutral"}>
              {canPublish ? "Aprobado" : submission.status.replaceAll("_", " ")}
            </StatusPill>
            <StatusPill tone={published ? "good" : "neutral"}>
              {published ? "Publicado en Comunidad" : "No publicado"}
            </StatusPill>
            {week ? (
              <Link className="text-link" href={`/proyectos/${week.week}/entrega`}>
                Ver entrega técnica <ExternalLink />
              </Link>
            ) : null}
            {published ? (
              <Link className="text-link" href={`/galeria/${submission.id}`}>
                Abrir en Comunidad <ExternalLink />
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <section className="panel my-projects-editor-card" aria-labelledby="presentation-editor-title">
        <div className="panel__header">
          <div>
            <p className="eyebrow">Presentación</p>
            <h2 id="presentation-editor-title">Antes de publicar</h2>
          </div>
        </div>
        <PresentationForm
          canPublish={canPublish}
          initialBrandColor={brandColor}
          initialGalleryPublished={published && canPublish}
          initialMedia={initialMedia}
          submissionId={submission.id}
        />
      </section>
    </div>
  );
}
