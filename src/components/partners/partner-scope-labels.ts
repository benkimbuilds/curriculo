import type { PartnerScope } from "@/modules/partners/types";

export const partnerScopeLabels: Record<PartnerScope, { label: string; detail: string; help: string }> = {
  personal: {
    label: "Datos personales",
    detail: "Nombre y correo",
    help: "Añade displayName y email en profile. locale e inscripción van siempre con cualquier grant.",
  },
  curriculum_status: {
    label: "Estado en el currículo",
    detail: "Semana, módulo y clase actual",
    help: "Añade el bloque curriculum (programa, semana, módulo, clase y avance). Sin duplicar datos de profile.",
  },
};
