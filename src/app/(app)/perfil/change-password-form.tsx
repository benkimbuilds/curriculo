"use client";

import { Eye, EyeOff } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/modules/auth/client";

const MIN_PASSWORD = 10;
const MAX_PASSWORD = 128;

type PasswordFieldKey = "current" | "next" | "confirm";

export function ChangePasswordForm() {
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState<Record<PasswordFieldKey, boolean>>({
    current: false,
    next: false,
    confirm: false,
  });

  function toggleVisible(key: PasswordFieldKey) {
    setVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    const revokeOtherSessions = data.get("revokeOtherSessions") === "on";

    if (newPassword.length < MIN_PASSWORD || newPassword.length > MAX_PASSWORD) {
      toast.error(`La nueva contraseña debe tener entre ${MIN_PASSWORD} y ${MAX_PASSWORD} caracteres.`);
      return;
    }
    if (newPassword !== confirmation) {
      toast.error("La confirmación no coincide con la nueva contraseña.");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("La nueva contraseña debe ser distinta a la actual.");
      return;
    }

    setPending(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });
      if (result.error) {
        const message = result.error.message?.toLowerCase() ?? "";
        if (message.includes("invalid") || message.includes("password")) {
          toast.error("La contraseña actual no es correcta.");
        } else {
          toast.error("No pudimos actualizar la contraseña. Intenta de nuevo.");
        }
        return;
      }
      toast.success(
        revokeOtherSessions
          ? "Contraseña actualizada. Cerramos tus otras sesiones."
          : "Contraseña actualizada.",
      );
      form.reset();
    } catch {
      toast.error("No pudimos actualizar la contraseña. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-stack profile-password-form" onSubmit={submit}>
      <div className="profile-editor__header">
        <div>
          <h2 id="profile-security-title">Contraseña</h2>
          <p className="profile-editor__lede">
            Cambia tu acceso cuando quieras. Te pedimos la contraseña actual para confirmar que eres tú.
          </p>
        </div>
      </div>

      <label>
        Contraseña actual
        <span className="password-field">
          <input
            autoComplete="current-password"
            id="profile-current-password"
            minLength={MIN_PASSWORD}
            name="currentPassword"
            placeholder="Tu contraseña actual"
            required
            type={visible.current ? "text" : "password"}
          />
          <button
            aria-controls="profile-current-password"
            aria-label={visible.current ? "Ocultar contraseña actual" : "Mostrar contraseña actual"}
            aria-pressed={visible.current}
            className="password-field__toggle"
            onClick={() => toggleVisible("current")}
            type="button"
          >
            {visible.current ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </span>
      </label>

      <div className="profile-editor__fields">
        <label>
          Nueva contraseña
          <span className="password-field">
            <input
              autoComplete="new-password"
              id="profile-new-password"
              maxLength={MAX_PASSWORD}
              minLength={MIN_PASSWORD}
              name="newPassword"
              placeholder={`Mínimo ${MIN_PASSWORD} caracteres`}
              required
              type={visible.next ? "text" : "password"}
            />
            <button
              aria-controls="profile-new-password"
              aria-label={visible.next ? "Ocultar nueva contraseña" : "Mostrar nueva contraseña"}
              aria-pressed={visible.next}
              className="password-field__toggle"
              onClick={() => toggleVisible("next")}
              type="button"
            >
              {visible.next ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        <label>
          Confirmar nueva contraseña
          <span className="password-field">
            <input
              autoComplete="new-password"
              id="profile-confirm-password"
              maxLength={MAX_PASSWORD}
              minLength={MIN_PASSWORD}
              name="confirmation"
              placeholder="Escríbela otra vez"
              required
              type={visible.confirm ? "text" : "password"}
            />
            <button
              aria-controls="profile-confirm-password"
              aria-label={visible.confirm ? "Ocultar confirmación" : "Mostrar confirmación"}
              aria-pressed={visible.confirm}
              className="password-field__toggle"
              onClick={() => toggleVisible("confirm")}
              type="button"
            >
              {visible.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
      </div>

      <label className="check-label">
        <input defaultChecked name="revokeOtherSessions" type="checkbox" />
        <span>
          Cerrar sesión en otros dispositivos
          <small>Recomendado si crees que alguien más pudo usar tu cuenta.</small>
        </span>
      </label>

      <div className="profile-editor__actions">
        <button className="button button--primary" disabled={pending} type="submit">
          {pending ? "Actualizando…" : "Actualizar contraseña"}
        </button>
      </div>
    </form>
  );
}
