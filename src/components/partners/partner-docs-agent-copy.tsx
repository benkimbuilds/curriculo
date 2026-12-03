"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PARTNER_CODE_AGENT_INSTRUCTIONS } from "./partner-agent-instructions";

export function PartnerDocsAgentCopy() {
  const [copied, setCopied] = useState(false);

  async function copyInstructions() {
    try {
      await navigator.clipboard.writeText(PARTNER_CODE_AGENT_INSTRUCTIONS);
      setCopied(true);
      toast.success("Instrucciones copiadas");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  return (
    <button
      className="button button--primary partner-docs__copy-btn"
      onClick={() => {
        void copyInstructions();
      }}
      type="button"
    >
      {copied ? (
        <Check aria-hidden="true" size={15} strokeWidth={2.2} />
      ) : (
        <Copy aria-hidden="true" size={15} strokeWidth={2.2} />
      )}
      {copied ? "Copiado" : "Copiar instrucciones"}
    </button>
  );
}
