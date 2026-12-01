"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import { Spark } from "@/components/icons";
import { submitProjectAction, type SubmissionActionState } from "@/app/proyectos/actions";

const initialState: SubmissionActionState = { status: "idle", message: "" };
const DEFAULT_BRAND_COLOR = "#4F357C";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button className="button button--primary button--full" disabled={pending} type="submit">{pending ? "Guardando entrega…" : <>Enviar proyecto <Spark /></>}</button>;
}

export function SubmissionForm({ enrollmentId, week }: { enrollmentId: string; week: number }) {
  const [state, formAction] = useActionState(submitProjectAction, initialState);
  const [brandColor, setBrandColor] = useState(DEFAULT_BRAND_COLOR);

  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    toast[state.status === "success" ? "success" : "error"](state.message);
  }, [state]);

  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : DEFAULT_BRAND_COLOR;

  return (
    <form action={formAction} className="form-stack">
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
      <input name="week" type="hidden" value={week} />
      <label>Repositorio de GitHub<input name="repositoryUrl" pattern="https://github.com/.+/.+" placeholder="https://github.com/tu-usuario/tu-proyecto" required type="url" /><small>Debe ser un repositorio público.</small></label>
      <label>Commit exacto<input minLength={40} name="commitSha" pattern="[0-9a-fA-F]{40}|[0-9a-fA-F]{64}" placeholder="40 caracteres, por ejemplo: a1b2c3d4…" required /><small>Usaremos esta versión aunque después hagas nuevos cambios.</small></label>
      <label>Tu página publicada<input name="deploymentUrl" placeholder="https://tu-proyecto.pages.dev" required type="url" /></label>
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
        <small>Personaliza el fondo del título de tu proyecto en Comunidad.</small>
      </label>
      <label>¿Qué fue lo más difícil?<textarea maxLength={1000} minLength={20} name="reflection" placeholder="Cuéntanos brevemente cómo resolviste un reto…" required rows={5} /></label>
      <label className="check-label"><input name="ownership" required type="checkbox" /><span>Confirmo que este es mi trabajo y que no contiene datos personales sensibles.</span></label>
      <SubmitButton />
    </form>
  );
}
