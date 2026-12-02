"use client";

import { useEffect, useRef } from "react";

import type { PartnerEmbedMode } from "@/modules/partners/types";

const SANDBOX =
  "allow-scripts allow-forms allow-popups allow-same-origin allow-popups-to-escape-sandbox";

type PartnerEmbedPanelProps = {
  title: string;
  embedMode: PartnerEmbedMode;
  embedUrl: string;
  targetOrigin: string;
  grantJwt: string;
  sandboxPreview?: boolean;
  onClose: () => void;
};

export function PartnerEmbedPanel({
  title,
  embedMode,
  embedUrl,
  targetOrigin,
  grantJwt,
  sandboxPreview = false,
  onClose,
}: PartnerEmbedPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;

    const postGrant = () => {
      frame.contentWindow?.postMessage(
        {
          type: "iquiti.partner.grant",
          grantJwt,
          contextUrl: "/api/partners/v1/context",
        },
        targetOrigin,
      );
    };

    frame.addEventListener("load", postGrant);
    // Retry once shortly after mount in case load already fired.
    const timer = window.setTimeout(postGrant, 400);
    return () => {
      frame.removeEventListener("load", postGrant);
      window.clearTimeout(timer);
    };
  }, [grantJwt, targetOrigin]);

  return (
    <div className="partner-embed" role="dialog" aria-modal="true" aria-label={title}>
      <div className="partner-embed__chrome">
        <div>
          <p className="eyebrow">{embedMode === "agent_template" ? "Agente partner" : "Integración partner"}</p>
          <h2>{title}</h2>
        </div>
        <div className="partner-embed__chrome-actions">
          {sandboxPreview ? <span className="partner-embed__badge">Sandbox</span> : null}
          <button className="button button--ghost" onClick={onClose} type="button">
            Cerrar
          </button>
        </div>
      </div>
      {embedMode === "agent_template" ? (
        <div className="partner-agent-shell">
          <aside className="partner-agent-shell__rail">
            <p className="eyebrow">Iquiti</p>
            <strong>Plantilla de agente</strong>
            <p>La conversación y la lógica corren en la infraestructura del partner.</p>
          </aside>
          <iframe
            className="partner-embed__frame partner-embed__frame--agent"
            ref={iframeRef}
            sandbox={SANDBOX}
            src={embedUrl}
            title={title}
          />
        </div>
      ) : (
        <iframe
          className="partner-embed__frame"
          ref={iframeRef}
          sandbox={SANDBOX}
          src={embedUrl}
          title={title}
        />
      )}
    </div>
  );
}
