"use client";

import { HelpCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import { updateProfileAction } from "@/modules/community/db-actions";

type ProfileFormValues = {
  chosenName: string;
  githubUsername: string;
  linkedinUrl: string;
  xHandle: string;
  instagramHandle: string;
  showSocialLinks: boolean;
  bio: string;
  profileVisible: boolean;
  isMinor: boolean;
};

function readFormValues(form: HTMLFormElement): Omit<ProfileFormValues, "isMinor"> {
  const data = new FormData(form);
  return {
    chosenName: String(data.get("chosenName") ?? "").trim(),
    githubUsername: String(data.get("githubUsername") ?? "").trim(),
    linkedinUrl: String(data.get("linkedinUrl") ?? "").trim(),
    xHandle: String(data.get("xHandle") ?? "").trim().replace(/^@/, ""),
    instagramHandle: String(data.get("instagramHandle") ?? "").trim().replace(/^@/, ""),
    showSocialLinks: data.get("showSocialLinks") === "on",
    bio: String(data.get("bio") ?? "").trim(),
    profileVisible: data.get("profileVisible") === "verified_users",
  };
}

function valuesMatch(current: Omit<ProfileFormValues, "isMinor">, initial: ProfileFormValues) {
  return (
    current.chosenName === initial.chosenName.trim() &&
    current.githubUsername === initial.githubUsername.trim() &&
    current.linkedinUrl === initial.linkedinUrl.trim() &&
    current.xHandle === initial.xHandle.trim().replace(/^@/, "") &&
    current.instagramHandle === initial.instagramHandle.trim().replace(/^@/, "") &&
    current.showSocialLinks === initial.showSocialLinks &&
    current.bio === initial.bio.trim() &&
    current.profileVisible === initial.profileVisible
  );
}

function SaveButton({ dirty }: { dirty: boolean }) {
  const { pending } = useFormStatus();
  const disabled = !dirty || pending;
  return (
    <button
      aria-disabled={disabled}
      className="button button--primary"
      disabled={disabled}
      type="submit"
    >
      {pending ? "Guardando…" : "Guardar cambios"}
    </button>
  );
}

export function ProfileForm({
  initial,
  justSaved = false,
}: {
  initial: ProfileFormValues;
  justSaved?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!justSaved) return;
    toast.success("Cambios guardados", { id: "profile-saved" });
    router.replace("/perfil");
  }, [justSaved, router]);

  const syncDirty = useCallback(() => {
    const form = formRef.current;
    if (!form) return;
    setDirty(!valuesMatch(readFormValues(form), initial));
  }, [initial]);

  const visibilityHint = initial.isMinor
    ? "Mientras tu cuenta esté marcada como menor de edad, el perfil permanece privado. Si es un error, contacta a tu mentor o a un administrador."
    : "Si lo activas, cuentas verificadas podrán ver tu perfil. Publicar cada proyecto en Comunidad se decide aparte en Mis proyectos.";
  const socialsHint = initial.isMinor
    ? "Disponible solo para cuentas mayores de edad con perfil público."
    : "Si lo activas, los íconos de LinkedIn, X e Instagram aparecerán debajo de tu GitHub en tus proyectos.";

  return (
    <form
      action={updateProfileAction}
      className="form-stack"
      onChange={syncDirty}
      onInput={syncDirty}
      ref={formRef}
    >
      <div className="profile-editor__header">
        <h2 id="profile-editor-title">Datos de perfil</h2>
        <div className="profile-editor__toggles">
          <div className="profile-inline-toggle">
            <span className="profile-inline-toggle__label">Perfil público</span>
            <span className="profile-info-tip" tabIndex={0} aria-label={visibilityHint}>
              <HelpCircle size={13} />
              <span className="profile-info-tip__bubble" role="tooltip">
                {visibilityHint}
              </span>
            </span>
            <label className={`profile-toggle${initial.isMinor ? " is-disabled" : ""}`}>
              <input
                aria-label="Perfil público"
                defaultChecked={initial.profileVisible}
                disabled={initial.isMinor}
                name="profileVisible"
                type="checkbox"
                value="verified_users"
              />
              <span className="profile-toggle__track" aria-hidden="true" />
            </label>
          </div>

          <div className="profile-inline-toggle">
            <span className="profile-inline-toggle__label">Mostrar redes</span>
            <span className="profile-info-tip" tabIndex={0} aria-label={socialsHint}>
              <HelpCircle size={13} />
              <span className="profile-info-tip__bubble" role="tooltip">
                {socialsHint}
              </span>
            </span>
            <label className={`profile-toggle${initial.isMinor ? " is-disabled" : ""}`}>
              <input
                aria-label="Mostrar redes sociales en mis proyectos"
                defaultChecked={initial.showSocialLinks}
                disabled={initial.isMinor}
                name="showSocialLinks"
                type="checkbox"
              />
              <span className="profile-toggle__track" aria-hidden="true" />
            </label>
          </div>
        </div>
      </div>

      <div className="profile-editor__fields">
        <label>
          Nombre para mostrar
          <input defaultValue={initial.chosenName} maxLength={120} minLength={2} name="chosenName" required />
        </label>
        <label>
          Usuario de GitHub
          <div className="input-prefix">
            <span>github.com/</span>
            <input
              defaultValue={initial.githubUsername}
              maxLength={39}
              name="githubUsername"
              pattern="[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?"
              placeholder="tu-usuario"
            />
          </div>
        </label>
      </div>

      <label>
        Una breve presentación
        <textarea
          defaultValue={initial.bio}
          maxLength={240}
          name="bio"
          placeholder="Qué estás aprendiendo y qué quieres construir."
          rows={3}
        />
      </label>

      <div className="profile-editor__fields">
        <label>
          LinkedIn
          <input
            defaultValue={initial.linkedinUrl}
            maxLength={200}
            name="linkedinUrl"
            placeholder="https://linkedin.com/in/tu-perfil"
            type="text"
          />
        </label>
        <label>
          X (Twitter)
          <div className="input-prefix">
            <span>x.com/</span>
            <input
              defaultValue={initial.xHandle}
              maxLength={30}
              name="xHandle"
              placeholder="tu_usuario"
            />
          </div>
        </label>
        <label>
          Instagram
          <div className="input-prefix">
            <span>instagram.com/</span>
            <input
              defaultValue={initial.instagramHandle}
              maxLength={30}
              name="instagramHandle"
              placeholder="tu_usuario"
            />
          </div>
        </label>
      </div>

      <div className="profile-editor__actions">
        <SaveButton dirty={dirty} />
      </div>
    </form>
  );
}
