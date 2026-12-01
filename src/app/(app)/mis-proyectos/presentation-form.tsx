"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import {
  updateProjectPresentationAction,
  type PresentationActionState,
} from "./actions";

const initialState: PresentationActionState = { status: "idle", message: "" };
const DEFAULT_BRAND_COLOR = "#4F357C";

type MediaDraft = {
  url: string;
  device: "web" | "mobile";
  caption: string;
};

function SaveButton({ canPublish }: { canPublish: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className="button button--primary" disabled={pending} type="submit">
      {pending ? "Guardando…" : canPublish ? "Guardar presentación" : "Guardar borrador"}
    </button>
  );
}

export function PresentationForm({
  submissionId,
  canPublish,
  initialBrandColor,
  initialGalleryPublished,
  initialMedia,
}: {
  submissionId: string;
  canPublish: boolean;
  initialBrandColor: string;
  initialGalleryPublished: boolean;
  initialMedia: MediaDraft[];
}) {
  const [state, formAction] = useActionState(updateProjectPresentationAction, initialState);
  const [brandColor, setBrandColor] = useState(initialBrandColor || DEFAULT_BRAND_COLOR);
  const [media, setMedia] = useState<MediaDraft[]>(
    initialMedia.length ? initialMedia : [{ url: "", device: "web", caption: "" }],
  );
  const [galleryPublished, setGalleryPublished] = useState(
    canPublish ? initialGalleryPublished : false,
  );

  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    toast[state.status === "success" ? "success" : "error"](state.message);
  }, [state]);

  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : DEFAULT_BRAND_COLOR;

  function updateMedia(index: number, patch: Partial<MediaDraft>) {
    setMedia((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function addMedia() {
    setMedia((current) =>
      current.length >= 8 ? current : [...current, { url: "", device: "web", caption: "" }],
    );
  }

  function removeMedia(index: number) {
    setMedia((current) => {
      const next = current.filter((_, itemIndex) => itemIndex !== index);
      return next.length ? next : [{ url: "", device: "web", caption: "" }];
    });
  }

  return (
    <form action={formAction} className="form-stack my-projects-editor">
      <input name="submissionId" type="hidden" value={submissionId} />

      <label>
        Color de encabezado (HEX)
        <div className="color-hex-field">
          <input
            aria-label="Selector de color del proyecto"
            onChange={(event) => setBrandColor(event.target.value.toUpperCase())}
            type="color"
            value={pickerValue}
          />
          <input
            maxLength={7}
            name="brandColor"
            onChange={(event) => setBrandColor(event.target.value)}
            pattern="^#[0-9a-fA-F]{6}$"
            placeholder="#4F357C"
            type="text"
            value={brandColor}
          />
        </div>
        <small>Se usa en la tarjeta y el detalle cuando publicas en Comunidad.</small>
      </label>

      <fieldset className="my-projects-media">
        <legend>Capturas del proyecto</legend>
        <p className="form-hint">
          Agrega URLs de imágenes (o video) para mostrar cómo se ve tu proyecto antes de publicarlo.
        </p>
        <div className="my-projects-media__list">
          {media.map((item, index) => (
            <div className="my-projects-media__row" key={`media-${index}`}>
              <label>
                URL
                <input
                  name="mediaUrl"
                  onChange={(event) => updateMedia(index, { url: event.target.value })}
                  placeholder="https://…"
                  type="url"
                  value={item.url}
                />
              </label>
              <label>
                Dispositivo
                <select
                  name="mediaDevice"
                  onChange={(event) =>
                    updateMedia(index, {
                      device: event.target.value === "mobile" ? "mobile" : "web",
                    })
                  }
                  value={item.device}
                >
                  <option value="web">Web</option>
                  <option value="mobile">Móvil</option>
                </select>
              </label>
              <label>
                Pie de foto
                <input
                  name="mediaCaption"
                  onChange={(event) => updateMedia(index, { caption: event.target.value })}
                  placeholder="Vista principal"
                  type="text"
                  value={item.caption}
                />
              </label>
              <button
                className="button button--ghost my-projects-media__remove"
                onClick={() => removeMedia(index)}
                type="button"
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
        <button className="button button--ghost" disabled={media.length >= 8} onClick={addMedia} type="button">
          Agregar captura
        </button>
      </fieldset>

      <label className={`check-label my-projects-publish${canPublish ? "" : " is-disabled"}`}>
        <input
          checked={galleryPublished}
          disabled={!canPublish}
          name="galleryPublished"
          onChange={(event) => setGalleryPublished(event.target.checked)}
          type="checkbox"
        />
        <span>
          Publicar en Comunidad
          <small>
            {canPublish
              ? "Por defecto está apagado. Solo se muestra en la galería cuando lo activas."
              : "Disponible cuando esta entrega quede aprobada."}
          </small>
        </span>
      </label>

      <div className="my-projects-editor__actions">
        <SaveButton canPublish={canPublish} />
      </div>
    </form>
  );
}
