"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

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
      <div className="partner-embed__chrome partner-embed__chrome--quiet">
        <a
          className="partner-embed__quiet-link"
          href={embedUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Ir a sitio web
        </a>
        <button
          className="partner-embed__quiet-link"
          onClick={() => toast.message("Gracias. Revisaremos este contenido.")}
          type="button"
        >
          Reportar
        </button>
        {sandboxPreview ? <span className="partner-embed__badge">Sandbox</span> : null}
        <button
          aria-label="Cerrar"
          className="partner-embed__quiet-close"
          onClick={onClose}
          type="button"
        >
          Cerrar
        </button>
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
