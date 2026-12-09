"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";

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
  /** Docked above the FAB like IFIT assistant; default is the large overlay sheet. */
  placement?: "overlay" | "docked";
  onClose: () => void;
};

export function PartnerEmbedPanel({
  title,
  embedMode,
  embedUrl,
  targetOrigin,
  grantJwt,
  sandboxPreview = false,
  placement = "overlay",
  onClose,
}: PartnerEmbedPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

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

  useEffect(() => {
    if (!reportNotice) return;
    const timer = window.setTimeout(() => setReportNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [reportNotice]);

  const rootClass =
    placement === "docked"
      ? "partner-embed partner-embed--docked"
      : "partner-embed";

  return (
    <div className={rootClass} role="dialog" aria-modal={placement === "docked" ? undefined : true} aria-label={title}>
      <div className="partner-embed__chrome partner-embed__chrome--quiet">
        <button
          className="partner-embed__quiet-link partner-embed__report"
          onClick={() => setReportNotice("Gracias. Revisaremos este contenido.")}
          type="button"
        >
          <ShieldCheck aria-hidden="true" size={13} strokeWidth={2.2} />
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
      {reportNotice ? (
        <p className="partner-embed__notice" role="status">
          {reportNotice}
        </p>
      ) : null}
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
