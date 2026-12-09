"use client";

import { useState } from "react";
import { toast } from "sonner";

import type { IssuedGrant, PartnerEmbedMode } from "@/modules/partners/types";
import { PartnerEmbedPanel } from "./partner-embed-panel";

export function PartnerSandboxPreview({
  partnerId,
  partnerName,
  embedMode,
}: {
  partnerId: string;
  partnerName: string;
  embedMode: PartnerEmbedMode;
}) {
  const [session, setSession] = useState<IssuedGrant | null>(null);
  const [busy, setBusy] = useState(false);

  async function openPreview() {
    setBusy(true);
    try {
      const response = await fetch("/api/partners/grants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ partnerId, scopes: [], preview: true }),
      });
      const payload = (await response.json()) as IssuedGrant & { error?: string };
      if (!response.ok) throw new Error(payload.error || "No pudimos abrir el sandbox");
      setSession(payload);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos abrir el sandbox");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="button button--secondary" disabled={busy} onClick={() => void openPreview()} type="button">
        Vista previa sandbox
      </button>
      {session ? (
        <PartnerEmbedPanel
          embedMode={embedMode}
          embedUrl={session.embedUrl}
          grantJwt={session.grantJwt}
          partnerId={partnerId}
          sandboxPreview
          targetOrigin={session.targetOrigin}
          title={partnerName}
          onClose={() => setSession(null)}
          onPermissionsRevoked={() => setSession(null)}
        />
      ) : null}
    </>
  );
}
