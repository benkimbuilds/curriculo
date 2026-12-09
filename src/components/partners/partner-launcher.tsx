"use client";

import { useState } from "react";

import type { IssuedGrant, PartnerLaunchItem, PartnerScope } from "@/modules/partners/types";
import { PartnerConsentModal } from "./partner-consent-modal";
import { PartnerEmbedPanel } from "./partner-embed-panel";

type PartnerLauncherProps = {
  partners: PartnerLaunchItem[];
  isMinor?: boolean;
};

type ActiveSession = {
  partner: PartnerLaunchItem;
  grant: IssuedGrant;
};

export function PartnerLauncher({ partners, isMinor = false }: PartnerLauncherProps) {
  const [openList, setOpenList] = useState(false);
  const [pendingPartner, setPendingPartner] = useState<PartnerLaunchItem | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  if (partners.length === 0) return null;

  async function issueGrant(partner: PartnerLaunchItem, scopes: PartnerScope[]) {
    setBusy(true);
    setConsentError(null);
    try {
      const response = await fetch("/api/partners/grants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ partnerId: partner.id, scopes }),
      });
      const payload = (await response.json()) as IssuedGrant & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "No pudimos abrir el partner");
      }
      setPendingPartner(null);
      setOpenList(false);
      setConsentError(null);
      setSession({ partner, grant: payload });
    } catch (error) {
      setConsentError(error instanceof Error ? error.message : "No pudimos abrir el partner");
    } finally {
      setBusy(false);
    }
  }

  function selectPartner(partner: PartnerLaunchItem) {
    setSession(null);
    setConsentError(null);
    setPendingPartner(partner);
    setOpenList(false);
  }

  function closeAll() {
    setOpenList(false);
    setPendingPartner(null);
    setConsentError(null);
    setSession(null);
  }

  function onFabClick() {
    if (session || pendingPartner || openList) {
      closeAll();
      return;
    }
    if (partners.length === 1 && partners[0]) {
      selectPartner(partners[0]);
      return;
    }
    setOpenList(true);
  }

  const defaultPartner = partners[0];
  const expanded = Boolean(openList || pendingPartner || session);

  return (
    <div className="partner-launcher">
      {openList ? (
        <div className="partner-launcher__panel" role="menu">
          <p className="eyebrow">Partners</p>
          <ul>
            {partners.map((partner) => (
              <li key={partner.id}>
                <button onClick={() => selectPartner(partner)} type="button">
                  {partner.iconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img alt="" height={28} src={partner.iconUrl} width={28} />
                  ) : (
                    <span className="partner-launcher__fallback">{partner.name.slice(0, 1)}</span>
                  )}
                  <span>
                    <strong>{partner.name}</strong>
                    {partner.description ? <small>{partner.description}</small> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pendingPartner ? (
        <PartnerConsentModal
          busy={busy}
          errorMessage={consentError}
          isMinor={isMinor}
          partnerDescription={pendingPartner.description}
          partnerIconUrl={pendingPartner.iconUrl}
          partnerName={pendingPartner.name}
          placement="docked"
          onCancel={() => {
            setConsentError(null);
            setPendingPartner(null);
          }}
          onConfirm={(scopes) => void issueGrant(pendingPartner, scopes)}
          onContinueWithoutData={() => void issueGrant(pendingPartner, [])}
        />
      ) : null}

      {session ? (
        <PartnerEmbedPanel
          embedMode={session.partner.embedMode}
          embedUrl={session.grant.embedUrl}
          grantJwt={session.grant.grantJwt}
          placement="docked"
          targetOrigin={session.grant.targetOrigin}
          title={session.partner.name}
          onClose={() => setSession(null)}
        />
      ) : null}

      <div className="partner-launcher__fab-wrap">
        {!expanded ? (
          <span className="partner-launcher__tooltip" role="tooltip">
            {partners.length === 1
              ? defaultPartner?.name
              : partners.map((partner) => partner.name).join(", ")}
          </span>
        ) : null}
        <button
          aria-expanded={expanded}
          aria-label={
            expanded
              ? "Cerrar partner"
              : partners.length === 1
                ? `Abrir ${defaultPartner?.name}`
                : "Abrir partners"
          }
          className="partner-launcher__fab"
          onClick={onFabClick}
          type="button"
        >
          {defaultPartner?.iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="" height={46} src={defaultPartner.iconUrl} width={46} />
          ) : (
            <span>{defaultPartner?.name.slice(0, 1) ?? "P"}</span>
          )}
        </button>
      </div>
    </div>
  );
}
