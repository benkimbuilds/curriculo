"use client";

import { useState } from "react";
import { toast } from "sonner";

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

export function PartnerLauncher({ partners, isMinor = true }: PartnerLauncherProps) {
  const [openList, setOpenList] = useState(false);
  const [pendingPartner, setPendingPartner] = useState<PartnerLaunchItem | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [busy, setBusy] = useState(false);

  if (partners.length === 0) return null;

  async function issueGrant(partner: PartnerLaunchItem, scopes: PartnerScope[]) {
    setBusy(true);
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
      setSession({ partner, grant: payload });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos abrir el partner");
    } finally {
      setBusy(false);
    }
  }

  function selectPartner(partner: PartnerLaunchItem) {
    setPendingPartner(partner);
    setOpenList(false);
  }

  function onFabClick() {
    if (partners.length === 1 && partners[0]) {
      selectPartner(partners[0]);
      return;
    }
    setOpenList((value) => !value);
  }

  const defaultPartner = partners[0];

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

      <button
        aria-label={partners.length === 1 ? `Abrir ${defaultPartner?.name}` : "Abrir partners"}
        className="partner-launcher__fab"
        onClick={onFabClick}
        type="button"
      >
        {defaultPartner?.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="" height={28} src={defaultPartner.iconUrl} width={28} />
        ) : (
          <span>{defaultPartner?.name.slice(0, 1) ?? "P"}</span>
        )}
      </button>

      {pendingPartner ? (
        <PartnerConsentModal
          busy={busy}
          isMinor={isMinor}
          partnerName={pendingPartner.name}
          onCancel={() => setPendingPartner(null)}
          onConfirm={(scopes) => void issueGrant(pendingPartner, scopes)}
          onContinueWithoutData={() => void issueGrant(pendingPartner, [])}
        />
      ) : null}

      {session ? (
        <PartnerEmbedPanel
          embedMode={session.partner.embedMode}
          embedUrl={session.grant.embedUrl}
          grantJwt={session.grant.grantJwt}
          targetOrigin={session.grant.targetOrigin}
          title={session.partner.name}
          onClose={() => setSession(null)}
        />
      ) : null}
    </div>
  );
}
