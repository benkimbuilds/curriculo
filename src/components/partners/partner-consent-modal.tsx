"use client";

import { useMemo, useState } from "react";

import { type PartnerScope } from "@/modules/partners/types";
import { FieldLabel } from "./partner-form";
import {
  toggleScopeGroup,
  visiblePartnerScopeGroups,
  type PartnerScopeGroup,
} from "./partner-scope-groups";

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
  const groups = useMemo(() => visiblePartnerScopeGroups(isMinor), [isMinor]);
  const [selected, setSelected] = useState<PartnerScope[]>(() =>
    initialScopes.filter((scope) => groups.some((group) => group.id === scope)),
  );

  function toggleGroup(group: PartnerScopeGroup) {
    setSelected((current) => toggleScopeGroup(group, current).scopes);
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
          {groups.map((group) => {
            const checked = selected.includes(group.id);
            return (
              <li key={group.id}>
                <label>
                  <input
                    checked={checked}
                    disabled={busy}
                    onChange={() => toggleGroup(group)}
                    type="checkbox"
                  />
                  <span>
                    <FieldLabel help={group.help}>
                      <strong>{group.label}</strong>
                    </FieldLabel>
                    <small>{group.detail}</small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {groups.length === 0 ? (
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
