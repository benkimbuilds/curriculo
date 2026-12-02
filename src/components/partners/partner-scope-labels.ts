import type { PartnerScope } from "@/modules/partners/types";

export const partnerScopeLabels: Record<PartnerScope, { label: string; detail: string }> = {
  "profile.display_name": {
    label: "Nombre para mostrar",
    detail: "Tu nombre preferido o el de la cuenta",
  },
  "profile.locale": {
    label: "Idioma / región",
    detail: "Preferencia de locale del perfil",
  },
  "profile.email": {
    label: "Correo electrónico",
    detail: "Solo si lo autorizas explícitamente",
  },
  "learning.enrollment": {
    label: "Estado de inscripción",
    detail: "Modo y estatus de tu inscripción activa",
  },
  "learning.current_week": {
    label: "Semana actual",
    detail: "Progreso estimado en el programa",
  },
  "learning.progress_summary": {
    label: "Resumen de progreso",
    detail: "Semanas completadas y actividad reciente",
  },
};
