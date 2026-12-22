"use client";

import { Check, Copy, Printer } from "lucide-react";
import { useState } from "react";

export function AdminQrActions({ checkInUrl }: { checkInUrl: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(checkInUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  }

  return (
    <div className="attendance-qr__actions">
      <button className="button button--secondary" onClick={handleCopy} type="button">
        {copied ? <Check size={16} /> : <Copy size={16} />}
        {copied ? "Enlace copiado" : "Copiar enlace"}
      </button>
      <button className="button button--secondary" onClick={() => window.print()} type="button">
        <Printer size={16} />
        Imprimir QR
      </button>
    </div>
  );
}
