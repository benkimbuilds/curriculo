"use client";

import { Heart, MessageSquare, ChevronDown, ChevronUp, Flag, Pencil, Plus, Rocket } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/ui";
import {
  createGalleryCommentAction,
  createGalleryUpdateAction,
  editGalleryUpdateAction,
  removeOwnGalleryCommentAction,
  toggleGalleryCommentLikeAction,
  toggleGalleryUpdateLikeAction,
} from "@/modules/community/db-actions";
import type { GalleryFeedItemView } from "@/modules/community/db-community";

import { CommentReportButton } from "./comment-report-button";

function LikeControl({
  liked,
  count,
  action,
  interactive,
  label,
}: {
  liked: boolean;
  count: number;
  action: (() => Promise<void>) | null;
  interactive: boolean;
  label: string;
}) {
  const countText = count > 0 ? String(count) : "";
  if (!interactive || !action) {
    return (
      <span aria-label={`${count} me gusta`} className="like-count" title={`${count} me gusta`}>
        <Heart size={13} />
        {countText ? <span>{countText}</span> : null}
      </span>
    );
  }
  return (
    <form action={action} className="like-form">
      <button
        aria-label={liked ? `Quitar me gusta de ${label}` : `Me gusta ${label}`}
        aria-pressed={liked}
        className={`like-btn${liked ? " is-liked" : ""}`}
        type="submit"
      >
        <Heart fill={liked ? "currentColor" : "none"} size={13} />
        {countText ? <span>{countText}</span> : null}
      </button>
    </form>
  );
}

const avatarColors = ["clay", "blue", "green", "yellow", "violet"] as const;

function avatarColorFor(name: string) {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash + name.charCodeAt(index) * (index + 1)) % avatarColors.length;
  }
  return avatarColors[hash] ?? "clay";
}

function relativeTime(dateInput: Date | string) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const divisions: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
    { amount: 60, unit: "second" },
    { amount: 60, unit: "minute" },
    { amount: 24, unit: "hour" },
    { amount: 7, unit: "day" },
    { amount: 4.34524, unit: "week" },
    { amount: 12, unit: "month" },
    { amount: Number.POSITIVE_INFINITY, unit: "year" },
  ];

  let duration = seconds;
  const formatter = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" });
  for (const division of divisions) {
    if (Math.abs(duration) < division.amount) {
      return formatter.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return formatter.format(0, "second");
}

function FeedItemCard({
  submissionId,
  item,
  isOwner,
  readonly,
}: {
  submissionId: string;
  item: GalleryFeedItemView;
  isOwner: boolean;
  readonly: boolean;
}) {
  const [threadOpen, setThreadOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const commentCount = item.comments.length;
  const threadLabel =
    commentCount === 0
      ? readonly
        ? "Sin comentarios"
        : "Comentar"
      : commentCount === 1
        ? "1 comentario"
        : `${commentCount} comentarios`;

  const submitComment = readonly ? null : createGalleryCommentAction.bind(null, submissionId);
  const submitEdit =
    isOwner && !readonly && item.kind === "milestone"
      ? editGalleryUpdateAction.bind(null, submissionId, item.id)
      : null;

  return (
    <article className={`project-feed__card${item.kind === "launch" ? " project-feed__card--launch" : ""}`}>
      <div className="project-feed__card-head">
        <span className={`project-feed__kind project-feed__kind--${item.kind}`}>
          {item.kind === "launch" ? <Rocket size={12} /> : <Flag size={12} />}
          {item.kind === "launch" ? "Lanzamiento" : "Hito"}
        </span>
        <time className="project-feed__time" dateTime={new Date(item.createdAt).toISOString()}>
          {relativeTime(item.createdAt)}
        </time>
        {submitEdit ? (
          <button
            className="project-feed__edit-btn"
            onClick={() => setEditing((value) => !value)}
            type="button"
          >
            <Pencil size={12} /> {editing ? "Cancelar" : "Editar"}
          </button>
        ) : null}
      </div>

      {editing && submitEdit ? (
        <form action={submitEdit} className="project-feed__form">
          <input
            defaultValue={item.title}
            maxLength={160}
            minLength={3}
            name="title"
            placeholder="Título del hito"
            required
            type="text"
          />
          <textarea
            defaultValue={item.body ?? ""}
            maxLength={1000}
            name="body"
            placeholder="Detalles opcionales del avance…"
            rows={2}
          />
          <div className="project-feed__form-actions">
            <button
              className="button button--ghost"
              onClick={() => setEditing(false)}
              type="button"
            >
              Cancelar
            </button>
            <button className="button button--primary" type="submit">
              Guardar cambios
            </button>
          </div>
        </form>
      ) : (
        <div className="project-feed__content">
          <h3 className="project-feed__title">{item.title}</h3>
          {item.body ? <p className="project-feed__body">{item.body}</p> : null}
        </div>
      )}

      <div className="project-feed__card-foot">
        <LikeControl
          action={
            !readonly && !isOwner
              ? toggleGalleryUpdateLikeAction.bind(null, submissionId, item.id)
              : null
          }
          count={item.likeCount}
          interactive={!readonly}
          label={item.kind === "launch" ? "este lanzamiento" : "este hito"}
          liked={item.viewerHasLiked}
        />
        <button
          aria-expanded={threadOpen}
          className="project-feed__thread-toggle"
          onClick={() => setThreadOpen((open) => !open)}
          type="button"
        >
          <MessageSquare size={14} />
          <span>{threadLabel}</span>
          {threadOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {threadOpen ? (
        <div className="project-feed__thread">
          {item.comments.length > 0 ? (
            <ul className="comment-list">
              {item.comments.map((comment) => {
                const removeComment =
                  !readonly && comment.canDelete
                    ? removeOwnGalleryCommentAction.bind(null, comment.id)
                    : null;
                return (
                  <li className="comment-item" key={comment.id}>
                    <div aria-hidden="true" className="comment-item__rail" />
                    <Avatar
                      color={avatarColorFor(comment.authorName)}
                      name={comment.authorName}
                      size="sm"
                    />
                    <div className="comment-item__body">
                      <header className="comment-item__meta">
                        <strong>{comment.authorName}</strong>
                        <span aria-hidden="true">·</span>
                        <time dateTime={new Date(comment.createdAt).toISOString()}>
                          {relativeTime(comment.createdAt)}
                        </time>
                      </header>
                      <p>{comment.body}</p>
                      <div className="comment-item__actions">
                        <LikeControl
                          action={
                            !readonly && !comment.canDelete
                              ? toggleGalleryCommentLikeAction.bind(null, submissionId, comment.id)
                              : null
                          }
                          count={comment.likeCount}
                          interactive={!readonly}
                          label="este comentario"
                          liked={comment.viewerHasLiked}
                        />
                        {!readonly ? (
                          removeComment ? (
                            <form action={removeComment}>
                              <button className="comment-item__action" type="submit">
                                Eliminar
                              </button>
                            </form>
                          ) : (
                            <CommentReportButton
                              authorName={comment.authorName}
                              commentId={comment.id}
                            />
                          )
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {readonly ? (
            <p className="comment-readonly-note">
              Vista pública: puedes leer el hilo. Para participar, únete a la comunidad.
            </p>
          ) : submitComment ? (
            <form action={submitComment} className="comment-composer">
              <input name="updateId" type="hidden" value={item.id} />
              <div className="comment-composer__shell">
                <div className="comment-composer__fields">
                  <label className="sr-only" htmlFor={`comment-body-${item.id}`}>
                    Escribe un comentario
                  </label>
                  <textarea
                    id={`comment-body-${item.id}`}
                    maxLength={600}
                    minLength={2}
                    name="body"
                    placeholder="Escribe un comentario en este hito…"
                    required
                    rows={2}
                  />
                  <div className="comment-composer__footer">
                    <p>Sin enlaces ni datos personales · máx. 600</p>
                    <button className="button button--primary" type="submit">
                      Comentar
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function ProjectFeed({
  submissionId,
  items,
  isOwner = false,
  readonly = false,
}: {
  submissionId: string;
  items: readonly GalleryFeedItemView[];
  isOwner?: boolean;
  readonly?: boolean;
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const submitNewUpdate =
    isOwner && !readonly ? createGalleryUpdateAction.bind(null, submissionId) : null;

  return (
    <section className="project-feed" id="comentarios">
      <div className="project-feed__header">
        <div>
          <h2>Actividad del proyecto</h2>
        </div>
        {submitNewUpdate ? (
          <button
            className="button button--primary project-feed__add-btn"
            onClick={() => setComposerOpen((open) => !open)}
            type="button"
          >
            <Plus size={14} /> Nuevo hito
          </button>
        ) : null}
      </div>

      {composerOpen && submitNewUpdate ? (
        <form action={submitNewUpdate} className="project-feed__composer">
          <input
            maxLength={160}
            minLength={3}
            name="title"
            placeholder="¿Qué lograste en este avance? (ej. Primeros 10 usuarios activos)"
            required
            type="text"
          />
          <textarea
            maxLength={1000}
            name="body"
            placeholder="Cuenta un poco más del avance (opcional)…"
            rows={3}
          />
          <div className="project-feed__form-actions">
            <button
              className="button button--ghost"
              onClick={() => setComposerOpen(false)}
              type="button"
            >
              Cancelar
            </button>
            <button className="button button--primary" type="submit">
              Publicar hito
            </button>
          </div>
        </form>
      ) : null}

      <div className="project-feed__list">
        {items.map((item) => (
          <FeedItemCard
            isOwner={isOwner}
            item={item}
            key={item.id}
            readonly={readonly}
            submissionId={submissionId}
          />
        ))}
      </div>
    </section>
  );
}
