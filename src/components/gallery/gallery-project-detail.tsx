import type { CSSProperties } from "react";
import Link from "next/link";

import { BackLink } from "@/components/back-link";
import { ExternalLink, GitBranch, Message, Shield } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { reportGalleryEntryAction } from "@/modules/community/db-actions";
import type { GalleryProjectDetail } from "@/modules/community/db-community";

import { GalleryBookmarkButton } from "./gallery-bookmark-button";
import { GalleryStarButton } from "./gallery-star-button";
import { ProjectFeed } from "./project-feed";
import { ProjectMediaShowcase } from "./project-media-showcase";
import {
  GALLERY_DETAIL_BASE,
  galleryAccentForId,
  type GallerySurface,
} from "./gallery-shared";

export function GalleryProjectDetailView({
  surface,
  project,
  backHref,
  backLabel,
  isOwner = false,
}: {
  surface: GallerySurface;
  project: GalleryProjectDetail;
  backHref: string;
  backLabel: string;
  isOwner?: boolean;
  hasReviewed?: boolean;
}) {
  const interactive = surface === "community";
  const reportProject = interactive ? reportGalleryEntryAction.bind(null, project.id) : null;
  const submittedLabel = new Intl.DateTimeFormat("es-MX", {
    dateStyle: "long",
    timeZone: "America/Mexico_City",
  }).format(project.submittedAt);
  const detailPath = `${GALLERY_DETAIL_BASE[surface]}/${project.id}`;
  const accent = galleryAccentForId(project.id);
  const commentLabel =
    project.commentCount === 1 ? "1 comentario" : `${project.commentCount} comentarios`;

  const heroStyle = project.brandColor
    ? ({ "--project-brand-color": project.brandColor } as CSSProperties)
    : undefined;

  return (
    <div className={`project-detail${interactive ? "" : " project-detail--public"}`}>
      <div className="project-detail__top">
        <header
          className={`project-detail__hero project-detail__hero--${accent}${
            project.brandColor ? " project-detail__hero--custom" : ""
          }`}
          style={heroStyle}
        >
          <div className="project-detail__hero-inner">
            <BackLink href={backHref}>{backLabel}</BackLink>
            <div className="project-detail__hero-copy">
              <h1 className="project-detail__title">
                {project.title}
                <em aria-hidden="true">.</em>
              </h1>
              {project.tagline ? <p className="project-detail__tagline">{project.tagline}</p> : null}
            </div>
          </div>
        </header>

        <div className="project-detail__actions-wrap">
          <div className="project-detail__actions">
            <div className="project-detail__links">
              <a
                className="button button--ghost"
                href={project.repositoryUrl}
                rel="noreferrer"
                target="_blank"
              >
                <GitBranch /> Ver código
              </a>
              {project.deploymentUrl ? (
                <a
                  className="button button--primary"
                  href={project.deploymentUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Abrir proyecto <ExternalLink />
                </a>
              ) : null}
            </div>
            <div className="project-detail__engagement">
              <GalleryBookmarkButton
                bookmarked={project.viewerHasBookmarked}
                interactive={interactive}
                submissionId={project.id}
              />
              <GalleryStarButton
                disabled={isOwner}
                interactive={interactive}
                returnTo={detailPath}
                size="lg"
                starCount={project.starCount}
                starred={project.viewerHasStarred}
                submissionId={project.id}
              />
              <a className="project-detail__comments" href="#comentarios">
                <Message /> {commentLabel}
              </a>
            </div>
          </div>
        </div>
      </div>

      {!interactive ? (
        <aside className="community-notice community-notice--compact project-detail__cta">
          <Shield />
          <div>
            <strong>Vista pública</strong>
            <p>
              Aquí puedes explorar el proyecto. Para creer, comentar o publicar el tuyo,{" "}
              <Link className="text-link" href="/registro">
                únete a la comunidad
              </Link>
              .
            </p>
          </div>
        </aside>
      ) : null}

      <div className="project-detail__profile">
        <aside className="project-detail__profile-side">
          <div className="project-detail__profile-card">
            <div className="project-detail__profile-head">
              <Avatar color={accent} name={project.author} size="lg" />
              <div className="project-detail__profile-identity">
                <p className="eyebrow">Emprendedor</p>
                <h2>{project.author}</h2>
                <small className="project-detail__week">
                  Semana {String(project.week).padStart(2, "0")} · {project.technology}
                </small>
              </div>
            </div>
            {project.authorBio ? <p className="project-detail__bio">{project.authorBio}</p> : null}
            {project.authorGithubUsername ? (
              <a
                className="project-detail__github"
                href={`https://github.com/${project.authorGithubUsername}`}
                rel="noreferrer"
                target="_blank"
              >
                <GitBranch /> {project.authorGithubUsername} <ExternalLink />
              </a>
            ) : null}
            {project.authorSocialLinks &&
            (project.authorSocialLinks.linkedin ||
              project.authorSocialLinks.x ||
              project.authorSocialLinks.instagram) ? (
              <div aria-label="Redes sociales" className="project-detail__socials">
                {project.authorSocialLinks.linkedin ? (
                  <a
                    aria-label="LinkedIn"
                    className="project-detail__social-link"
                    href={project.authorSocialLinks.linkedin}
                    rel="noreferrer"
                    target="_blank"
                    title="LinkedIn"
                  >
                    <svg aria-hidden="true" fill="currentColor" height="15" viewBox="0 0 24 24" width="15">
                      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                    </svg>
                  </a>
                ) : null}
                {project.authorSocialLinks.x ? (
                  <a
                    aria-label="X"
                    className="project-detail__social-link"
                    href={project.authorSocialLinks.x}
                    rel="noreferrer"
                    target="_blank"
                    title="X"
                  >
                    <svg aria-hidden="true" fill="currentColor" height="14" viewBox="0 0 24 24" width="14">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  </a>
                ) : null}
                {project.authorSocialLinks.instagram ? (
                  <a
                    aria-label="Instagram"
                    className="project-detail__social-link"
                    href={project.authorSocialLinks.instagram}
                    rel="noreferrer"
                    target="_blank"
                    title="Instagram"
                  >
                    <svg aria-hidden="true" fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="15">
                      <rect height="20" rx="5" ry="5" width="20" x="2" y="2" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                    </svg>
                  </a>
                ) : null}
              </div>
            ) : null}
            <dl className="project-detail__facts">
              <div>
                <dt>Compartido</dt>
                <dd>{submittedLabel}</dd>
              </div>
              <div>
                <dt>Código</dt>
                <dd>
                  <a
                    className="project-detail__commit"
                    href={project.repositoryUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <code>{project.commitSha.slice(0, 7)}</code>
                  </a>
                </dd>
              </div>
            </dl>
            {interactive && !isOwner && reportProject ? (
              <details className="project-detail__report">
                <summary>
                  <Shield /> Reportar contenido
                </summary>
                <form action={reportProject} className="form-stack">
                  <label>
                    Motivo del reporte
                    <select name="reason" required>
                      <option value="personal_information">Datos personales</option>
                      <option value="harassment">Acoso</option>
                      <option value="hate_or_discrimination">Odio o discriminación</option>
                      <option value="sexual_content">Contenido sexual</option>
                      <option value="spam">Spam</option>
                      <option value="copyright">Derechos de autor</option>
                      <option value="other_safety_concern">Otro riesgo de seguridad</option>
                    </select>
                  </label>
                  <label>
                    Detalles (opcional)
                    <textarea
                      maxLength={500}
                      name="details"
                      placeholder="Agrega contexto para el equipo de moderación…"
                      rows={2}
                    />
                  </label>
                  <button className="button button--ghost" type="submit">
                    Enviar reporte
                  </button>
                </form>
              </details>
            ) : null}
          </div>
        </aside>

        <div className="project-detail__profile-main">
          <ProjectMediaShowcase
            deploymentUrl={project.deploymentUrl}
            media={project.media}
            projectTitle={project.title}
          />

          <section className="project-detail__story">
            <p className="eyebrow">El proyecto</p>
            <p>{project.description}</p>
          </section>

          <ProjectFeed
            isOwner={isOwner}
            items={project.feedItems}
            readonly={!interactive}
            submissionId={project.id}
          />
        </div>
      </div>
    </div>
  );
}
