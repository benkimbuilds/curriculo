"use client";

import { useMemo, useState } from "react";
import { ShieldCheck, X } from "lucide-react";

import { type PartnerScope } from "@/modules/partners/types";
import { FieldLabel } from "./partner-form";
import {
  toggleScopeGroup,
  visiblePartnerScopeGroups,
  type PartnerScopeGroup,
} from "./partner-scope-groups";

type PartnerConsentModalProps = {
  partnerName: string;
  partnerIconUrl?: string | null;
  partnerDescription?: string | null;
  isMinor: boolean;
  initialScopes?: PartnerScope[];
  busy?: boolean;
  errorMessage?: string | null;
  /** Docked above the FAB (IFIT-style). Overlay stays centered for studio/demo uses. */
  placement?: "overlay" | "docked";
  onCancel: () => void;
  onContinueWithoutData: () => void;
  onConfirm: (scopes: PartnerScope[]) => void;
};

export function PartnerConsentModal({
  partnerName,
  partnerIconUrl = null,
  partnerDescription = null,
  isMinor,
  initialScopes = [],
  busy = false,
  errorMessage = null,
  placement = "overlay",
  onCancel,
  onContinueWithoutData,
  onConfirm,
}: PartnerConsentModalProps) {
  const groups = useMemo(() => visiblePartnerScopeGroups(isMinor), [isMinor]);
  const [selected, setSelected] = useState<PartnerScope[]>(() => {
    const allowed = groups.map((group) => group.id);
    if (initialScopes.length === 0) return allowed;
    return initialScopes.filter((scope) => allowed.includes(scope));
  });
  const docked = placement === "docked";

  function toggleGroup(group: PartnerScopeGroup) {
    setSelected((current) => toggleScopeGroup(group, current).scopes);
  }

  return (
    <div
      className={docked ? "partner-consent partner-consent--docked" : "partner-consent"}
      role="dialog"
      aria-modal={docked ? undefined : true}
      aria-labelledby="partner-consent-title"
    >
      <div className="partner-consent__card">
        <button
          aria-label="Cerrar"
          className="partner-consent__close"
          disabled={busy}
          onClick={onCancel}
          type="button"
        >
          <X aria-hidden="true" size={16} strokeWidth={2.2} />
        </button>
        <p className="eyebrow partner-consent__eyebrow">
          <ShieldCheck aria-hidden="true" size={16} strokeWidth={2.1} />
          Seguridad Iquiti
        </p>
        <div className="partner-consent__intro">
          {partnerIconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              className="partner-consent__partner-icon"
              height={56}
              src={partnerIconUrl}
              width={56}
            />
          ) : (
            <span aria-hidden="true" className="partner-consent__partner-fallback">
              {partnerName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <h2 id="partner-consent-title">{partnerName}</h2>
          {partnerDescription ? (
            <p className="partner-consent__partner-desc">{partnerDescription}</p>
          ) : null}
        </div>
        {errorMessage ? (
          <p className="partner-consent__alert" role="alert">
            {errorMessage}
          </p>
        ) : null}
        <p className="partner-consent__notice-copy">
          Estás consultando un partner externo. Elige qué datos puede recibir esta
          integración.
        </p>
        <ul className="partner-consent__scopes">
          {groups.map((group) => {
            const checked = selected.includes(group.id);
            return (
              <li key={group.id}>
                <label className="partner-consent__scope">
                  <span className="partner-consent__scope-main">
                    <input
                      checked={checked}
                      className="partner-consent__check"
                      disabled={busy}
                      onChange={() => toggleGroup(group)}
                      type="checkbox"
                    />
                    <FieldLabel help={group.help}>
                      <strong>{group.label}</strong>
                    </FieldLabel>
                  </span>
                  <small className="partner-consent__scope-detail">{group.detail}</small>
                </label>
              </li>
            );
          })}
        </ul>
        {groups.length === 0 ? (
          <p className="partner-consent__notice">No hay datos disponibles para compartir.</p>
        ) : null}
        <div className={docked ? "partner-consent__actions partner-consent__actions--inline" : "partner-consent__actions"}>
          <button
            className="button button--secondary"
            disabled={busy}
            onClick={onContinueWithoutData}
            type="button"
          >
            Continuar sin datos
          </button>
          <button
            className={
              docked
                ? "button button--primary partner-consent__accept"
                : "button partner-consent__accept"
            }
            disabled={busy || selected.length === 0}
            onClick={() => onConfirm(selected)}
            type="button"
          >
            {busy ? "Abriendo…" : "Aceptar y abrir"}
          </button>
        </div>
      </div>
    </div>
  );
}
