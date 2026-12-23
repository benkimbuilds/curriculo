"use client";

import { Check, Copy, Mail, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { createUserAction, type CreateUserActionState } from "./actions";

const initialState: CreateUserActionState = { status: "idle", message: "" };

const roleLabels = {
  student: "Estudiante",
  instructor: "Mentor",
  staff: "Staff",
  administrator: "Administración",
  curriculum_editor: "Edición curricular",
  developer_administrator: "Administración técnica",
  partner_developer: "Partner developer",
} as const;

export function CreateUserModal() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [formKey, setFormKey] = useState(0);
  const [passwordMode, setPasswordMode] = useState<"generate" | "custom">("generate");
  const [copied, setCopied] = useState(false);
  const [dismissedUserId, setDismissedUserId] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(createUserAction, initialState);

  const createdResult =
    state.status === "success" &&
    state.createdUser &&
    state.createdUser.userId !== dismissedUserId
      ? state.createdUser
      : null;

  useEffect(() => {
    if (state.status === "success" && state.createdUser) {
      toast.success(state.message);
      router.refresh();
    }
    if (state.status === "error") {
      toast.error(state.message);
    }
  }, [state, router]);

  function openModal() {
    if (state.createdUser) setDismissedUserId(state.createdUser.userId);
    setPasswordMode("generate");
    setCopied(false);
    setFormKey((k) => k + 1);
    dialog.current?.showModal();
  }

  function closeModal() {
    dialog.current?.close();
  }

  function resetForAnother() {
    if (state.createdUser) setDismissedUserId(state.createdUser.userId);
    setPasswordMode("generate");
    setCopied(false);
    setFormKey((k) => k + 1);
  }

  async function copyPassword(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Contraseña copiada al portapapeles.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No pudimos copiar automáticamente. Selecciónala manualmente.");
    }
  }

  return (
    <>
      <button
        className="button button--primary user-directory__create-btn"
        onClick={openModal}
        type="button"
      >
        <UserPlus size={15} />
        Nuevo usuario
      </button>

      <dialog className="quick-user-modal" ref={dialog}>
        <div className="quick-user-modal__header">
          <div className="quick-user-modal__title">
            <div className="quick-user-modal__heading-row">
              <h2>{createdResult ? "Usuario creado" : "Nuevo usuario"}</h2>
            </div>
            <p className="quick-user-modal__subtitle">
              {createdResult
                ? createdResult.email
                : "Crea una cuenta y elige si enviar sus accesos por correo."}
            </p>
          </div>
          <button
            aria-label="Cerrar"
            className="quick-user-modal__close"
            onClick={closeModal}
            type="button"
          >
            <X />
          </button>
        </div>

        {createdResult ? (
          <>
            <div className="quick-user-modal__form">
              <p className="moderation-case-meta">
                <strong>{createdResult.name}</strong> ya puede iniciar sesión.{" "}
                {createdResult.emailSent
                  ? "Se encoló un correo de bienvenida con sus credenciales."
                  : "No se envió correo; comparte la contraseña manualmente."}
              </p>

              <label>
                Contraseña generada
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    readOnly
                    style={{ fontFamily: "monospace", flex: 1 }}
                    type="text"
                    value={createdResult.temporaryPassword}
                  />
                  <button
                    className="button button--secondary quick-user-modal__btn"
                    onClick={() => copyPassword(createdResult.temporaryPassword)}
                    type="button"
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? "Copiada" : "Copiar"}
                  </button>
                </div>
              </label>
            </div>

            <div className="quick-user-modal__footer">
              <button
                className="button button--ghost quick-user-modal__btn"
                onClick={resetForAnother}
                type="button"
              >
                <UserPlus size={15} />
                Crear otro
              </button>
              <button
                className="button button--primary quick-user-modal__btn"
                onClick={closeModal}
                type="button"
              >
                Listo
              </button>
            </div>
          </>
        ) : (
          <>
            <form
              action={formAction}
              className="quick-user-modal__form"
              id="create-user-form"
              key={formKey}
            >
              <input name="passwordMode" type="hidden" value={passwordMode} />

              <label>
                Nombre completo
                <input
                  autoComplete="off"
                  maxLength={120}
                  minLength={2}
                  name="name"
                  placeholder="Ej. Ana García"
                  required
                  type="text"
                />
              </label>

              <label>
                Correo electrónico
                <input
                  autoComplete="off"
                  name="email"
                  placeholder="ana@ejemplo.com"
                  required
                  type="email"
                />
              </label>

              <fieldset>
                <legend>Roles en la organización</legend>
                <div className="quick-user-modal__roles">
                  {(Object.keys(roleLabels) as Array<keyof typeof roleLabels>).map((role) => (
                    <label key={role}>
                      <input
                        defaultChecked={role === "student"}
                        name="roles"
                        type="checkbox"
                        value={role}
                      />
                      <span>{roleLabels[role]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend>Contraseña</legend>
                <div className="admin-segmented" role="tablist" aria-label="Modo de contraseña">
                  <button
                    aria-selected={passwordMode === "generate"}
                    className={passwordMode === "generate" ? "is-active" : undefined}
                    onClick={() => setPasswordMode("generate")}
                    role="tab"
                    type="button"
                  >
                    Generar automática
                  </button>
                  <button
                    aria-selected={passwordMode === "custom"}
                    className={passwordMode === "custom" ? "is-active" : undefined}
                    onClick={() => setPasswordMode("custom")}
                    role="tab"
                    type="button"
                  >
                    Escribir contraseña
                  </button>
                </div>

                {passwordMode === "custom" ? (
                  <input
                    autoComplete="new-password"
                    maxLength={128}
                    minLength={10}
                    name="password"
                    placeholder="Mínimo 10 caracteres"
                    required
                    style={{ marginTop: 8 }}
                    type="text"
                  />
                ) : null}
              </fieldset>

              <fieldset>
                <legend>Acceso y notificación</legend>
                <div className="quick-user-modal__roles">
                  <label>
                    <input defaultChecked name="emailVerified" type="checkbox" value="true" />
                    <span>Marcar correo como verificado</span>
                  </label>
                  <label>
                    <input name="sendWelcomeEmail" type="checkbox" value="true" />
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Mail size={14} />
                      Enviar correo con las credenciales (si no, solo se genera)
                    </span>
                  </label>
                </div>
              </fieldset>
            </form>

            <div className="quick-user-modal__footer">
              <span />
              <div className="quick-user-modal__footer-actions">
                <button
                  className="button button--ghost quick-user-modal__btn"
                  disabled={pending}
                  onClick={closeModal}
                  type="button"
                >
                  Cancelar
                </button>
                <button
                  className="button button--primary quick-user-modal__btn"
                  disabled={pending}
                  form="create-user-form"
                  type="submit"
                >
                  {pending ? "Creando..." : "Crear usuario"}
                </button>
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
