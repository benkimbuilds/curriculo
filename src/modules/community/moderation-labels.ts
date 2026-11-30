// Pure constants shared by server and client moderation UI.
// Keep this file free of database imports so it can be bundled for the browser.
import type { ReportReason } from "./types";

export type ModerationSeverity = "high" | "medium" | "low";

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  personal_information: "Datos personales",
  harassment: "Acoso",
  hate_or_discrimination: "Odio o discriminación",
  sexual_content: "Contenido sexual",
  copyright: "Derechos de autor",
  other_safety_concern: "Otro riesgo de seguridad",
  spam: "Spam",
};

export const REPORT_REASON_SEVERITY: Record<ReportReason, ModerationSeverity> = {
  personal_information: "high",
  harassment: "high",
  hate_or_discrimination: "high",
  sexual_content: "high",
  copyright: "medium",
  other_safety_concern: "medium",
  spam: "low",
};

export const MODERATION_ACTION_LABELS: Record<string, string> = {
  content_hidden: "Proyecto ocultado",
  content_removed: "Proyecto eliminado",
  content_restored: "Proyecto restaurado",
  comment_hidden: "Comentario ocultado",
  comment_removed: "Comentario eliminado",
  comment_restored: "Comentario restaurado",
  report_claimed: "Tomado en revisión",
  report_dismissed: "Caso descartado",
};

export const NOTE_TEMPLATES: Record<"hide" | "remove" | "dismiss", string[]> = {
  hide: [
    "Datos personales visibles",
    "Lenguaje ofensivo o acoso",
    "Contenido sexual no apropiado",
  ],
  remove: ["Infracción grave reincidente", "Contenido ilegal o de riesgo"],
  dismiss: ["No infringe las normas", "Desacuerdo con la evaluación"],
};
