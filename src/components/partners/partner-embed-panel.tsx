"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Settings, ShieldCheck, ShieldOff } from "lucide-react";

import type { PartnerEmbedMode } from "@/modules/partners/types";

const SANDBOX =
  "allow-scripts allow-forms allow-popups allow-same-origin allow-popups-to-escape-sandbox";

type PartnerEmbedPanelProps = {
  title: string;
  embedMode: PartnerEmbedMode;
  embedUrl: string;
  targetOrigin: string;
  grantJwt: string;
  partnerId?: string;
  sandboxPreview?: boolean;
  /** Docked above the FAB like IFIT assistant; default is the large overlay sheet. */
  placement?: "overlay" | "docked";
  onClose: () => void;
  onPermissionsRevoked?: () => void;
};

export function PartnerEmbedPanel({
  title,
  embedMode,
  embedUrl,
  targetOrigin,
  grantJwt,
  partnerId,
  sandboxPreview = false,
  placement = "overlay",
  onClose,
  onPermissionsRevoked,
}: PartnerEmbedPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!menuOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  async function revokePermissions() {
    if (!partnerId) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      const response = await fetch(
        `/api/partners/preferences?partnerId=${encodeURIComponent(partnerId)}`,
        { method: "DELETE" },
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "No pudimos revocar los permisos");
      }
      onPermissionsRevoked?.();
      onClose();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No pudimos revocar los permisos");
    } finally {
      setBusy(false);
    }
  }

  const rootClass =
    placement === "docked"
      ? "partner-embed partner-embed--docked"
      : "partner-embed";

  return (
    <div className={rootClass} role="dialog" aria-modal={placement === "docked" ? undefined : true} aria-label={title}>
      <div className="partner-embed__chrome partner-embed__chrome--quiet">
        <div className="partner-embed__menu" ref={menuRef}>
          <button
            aria-controls={menuId}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Opciones de la integración"
            className="partner-embed__gear"
            disabled={busy}
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            <Settings aria-hidden="true" size={16} strokeWidth={2.1} />
          </button>
          {menuOpen ? (
            <div className="partner-embed__menu-panel" id={menuId} role="menu">
              <button
                className="partner-embed__menu-item"
                disabled={busy}
                onClick={() => {
                  setMenuOpen(false);
                  setNotice("Gracias. Revisaremos este contenido.");
                }}
                role="menuitem"
                type="button"
              >
                <ShieldCheck aria-hidden="true" size={14} strokeWidth={2.1} />
                Reportar
              </button>
              {partnerId ? (
                <button
                  className="partner-embed__menu-item partner-embed__menu-item--danger"
                  disabled={busy}
                  onClick={() => void revokePermissions()}
                  role="menuitem"
                  type="button"
                >
                  <ShieldOff aria-hidden="true" size={14} strokeWidth={2.1} />
                  {busy ? "Revocando…" : "Revocar permisos"}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {sandboxPreview ? <span className="partner-embed__badge">Sandbox</span> : null}
        <button
          aria-label="Cerrar"
          className="partner-embed__quiet-close"
          disabled={busy}
          onClick={onClose}
          type="button"
        >
          Cerrar
        </button>
      </div>
      {notice ? (
        <p className="partner-embed__notice" role="status">
          {notice}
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
