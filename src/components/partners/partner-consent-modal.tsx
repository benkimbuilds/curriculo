"use client";

import { useMemo, useState } from "react";

import {
  MINOR_BLOCKED_SCOPES,
  PARTNER_SCOPES,
  type PartnerScope,
} from "@/modules/partners/types";
import { partnerScopeLabels } from "./partner-scope-labels";

type PartnerConsentModalProps = {
  partnerName: string;
  isMinor: boolean;
  initialScopes?: PartnerScope[];
  busy?: boolean;
  onCancel: () => void;
  onContinueWithoutData: () => void;
  onConfirm: (scopes: PartnerScope[]) => void;
};

export function PartnerConsentModal({
  partnerName,
  isMinor,
  initialScopes = [],
  busy = false,
  onCancel,
  onContinueWithoutData,
  onConfirm,
}: PartnerConsentModalProps) {
  const availableScopes = useMemo(
    () =>
      PARTNER_SCOPES.filter((scope) => !(isMinor && MINOR_BLOCKED_SCOPES.includes(scope))),
    [isMinor],
  );
  const [selected, setSelected] = useState<PartnerScope[]>(
    initialScopes.filter((scope) => availableScopes.includes(scope)),
  );

  function toggle(scope: PartnerScope) {
    setSelected((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    );
  }

  return (
    <div className="partner-consent" role="dialog" aria-modal="true" aria-labelledby="partner-consent-title">
      <div className="partner-consent__card">
        <p className="eyebrow">Compartir datos</p>
        <h2 id="partner-consent-title">Antes de abrir {partnerName}</h2>
        <p>
          Elige qué contexto puede recibir esta integración. Puedes continuar sin compartir nada.
        </p>
        {isMinor ? (
          <p className="partner-consent__notice">
            Tu perfil está marcado como menor: no se pueden compartir datos personales con partners.
          </p>
        ) : null}
        <ul className="partner-consent__scopes">
          {availableScopes.map((scope) => {
            const meta = partnerScopeLabels[scope];
            const checked = selected.includes(scope);
            return (
              <li key={scope}>
                <label>
                  <input
                    checked={checked}
                    disabled={busy}
                    onChange={() => toggle(scope)}
                    type="checkbox"
                  />
                  <span>
                    <strong>{meta.label}</strong>
                    <small>{meta.detail}</small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {availableScopes.length === 0 ? (
          <p className="partner-consent__notice">No hay datos disponibles para compartir.</p>
        ) : null}
        <div className="partner-consent__actions">
          <button className="button button--ghost" disabled={busy} onClick={onCancel} type="button">
            Cancelar
          </button>
          <button
            className="button button--secondary"
            disabled={busy}
            onClick={onContinueWithoutData}
            type="button"
          >
            Continuar sin datos
          </button>
          <button
            className="button"
            disabled={busy || selected.length === 0}
            onClick={() => onConfirm(selected)}
            type="button"
          >
            Aceptar y abrir
          </button>
        </div>
      </div>
    </div>
  );
}
