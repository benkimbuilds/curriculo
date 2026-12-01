"use client";

import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { useEffect, useState } from "react";

import type { GalleryProjectMediaItem } from "@/modules/community/db-community";

function resolveVideoEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = parsed.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "vimeo.com") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
    if (host === "loom.com" && parsed.pathname.startsWith("/share/")) {
      const id = parsed.pathname.replace("/share/", "").split("/")[0];
      return id ? `https://www.loom.com/embed/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function ProjectMediaShowcase({
  media,
  projectTitle,
}: {
  media: readonly GalleryProjectMediaItem[];
  projectTitle: string;
  deploymentUrl?: string | null;
}) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxIndex(null);
      } else if (event.key === "ArrowLeft") {
        setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
      } else if (event.key === "ArrowRight") {
        setLightboxIndex((i) => (i === null ? null : Math.min(media.length - 1, i + 1)));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, media.length]);

  if (media.length === 0) return null;

  const activeItem = lightboxIndex !== null ? media[lightboxIndex] : null;
  const activeEmbedUrl =
    activeItem && activeItem.kind === "video" ? resolveVideoEmbedUrl(activeItem.url) : null;

  return (
    <>
      <div aria-label={`Imágenes y videos de ${projectTitle}`} className="project-media-strip">
        {media.map((item, idx) => (
          <button
            aria-label={item.caption || `Abrir vista ${idx + 1} de ${projectTitle}`}
            className={`project-media-item${
              item.device === "mobile" ? " project-media-item--mobile" : ""
            }`}
            key={`${item.url}-${idx}`}
            onClick={() => setLightboxIndex(idx)}
            type="button"
          >
            {item.kind === "video" ? (
              <span className="project-media-item__video-thumb">
                <Play size={22} />
                <span>{item.caption || "Ver video"}</span>
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={item.caption || `Vista ${idx + 1} de ${projectTitle}`}
                src={item.url}
              />
            )}
          </button>
        ))}
      </div>

      {activeItem && lightboxIndex !== null ? (
        <div
          aria-label={`Vista ampliada de ${projectTitle}`}
          aria-modal="true"
          className="project-media__lightbox"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
        >
          <div
            className="project-media__lightbox-content"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="project-media__lightbox-top">
              <span className="project-media__lightbox-title">
                {activeItem.caption || projectTitle}
              </span>
              <div className="project-media__lightbox-actions">
                {media.length > 1 ? (
                  <>
                    <button
                      aria-label="Anterior"
                      className="project-media__lightbox-close"
                      disabled={lightboxIndex === 0}
                      onClick={() => setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)))}
                      type="button"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="project-media__counter">
                      {lightboxIndex + 1} / {media.length}
                    </span>
                    <button
                      aria-label="Siguiente"
                      className="project-media__lightbox-close"
                      disabled={lightboxIndex === media.length - 1}
                      onClick={() =>
                        setLightboxIndex((i) =>
                          i === null ? null : Math.min(media.length - 1, i + 1),
                        )
                      }
                      type="button"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </>
                ) : null}
                <button
                  aria-label="Cerrar"
                  className="project-media__lightbox-close"
                  onClick={() => setLightboxIndex(null)}
                  type="button"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="project-media__lightbox-body">
              {activeItem.kind === "video" ? (
                activeEmbedUrl ? (
                  <iframe
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="project-media__lightbox-iframe"
                    src={activeEmbedUrl}
                    title={activeItem.caption || `Video de ${projectTitle}`}
                  />
                ) : (
                  <video
                    className="project-media__lightbox-video"
                    controls
                    playsInline
                    src={activeItem.url}
                  />
                )
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt={activeItem.caption || `Captura de ${projectTitle}`}
                  className="project-media__lightbox-img"
                  src={activeItem.url}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
