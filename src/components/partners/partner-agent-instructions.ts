import {
  PARTNER_ARCHITECTURE_IMAGE_PATH,
  PARTNER_ARCHITECTURE_MERMAID,
  PARTNER_ARCHITECTURE_SUMMARY,
} from "./partner-architecture";

/** Prompt listo para pegar en un agente de código (Cursor, Claude, etc.). */
export const PARTNER_CODE_AGENT_INSTRUCTIONS = `Implementa el consumo de contexto de un partner de Iquiti embebido en iframe.

## Arquitectura
Diagrama visual: ${PARTNER_ARCHITECTURE_IMAGE_PATH}

\`\`\`mermaid
${PARTNER_ARCHITECTURE_MERMAID}
\`\`\`

Flujo:
${PARTNER_ARCHITECTURE_SUMMARY.map((step, index) => `${index + 1}. ${step}`).join("\n")}

## Contrato
1. Iquiti carga tu app en un iframe y envía postMessage:
   {
     type: "iquiti.partner.grant",
     grantJwt: string,
     contextUrl: "/api/partners/v1/context",
     // Solo sandbox/demo:
     preview?: boolean,
     context?: PartnerContextDto
   }
2. Escucha solo mensajes con type === "iquiti.partner.grant".
3. Guarda event.origin para responder al parent si emites eventos.
4. En producción: GET contextUrl (absolutiza contra window.location.origin) con header
   Authorization: Bearer <grantJwt>.
5. No uses cookies de sesión de Iquiti. No caches el JWT como sesión permanente (TTL corto ~5 min).
6. La UI debe funcionar sin contexto (learner puede continuar sin datos, grant vacío/expirado, o scopes no autorizados).

## Scopes → campos
- Baseline (con grant válido): profile.locale, profile.enrollmentStatus, profile.enrollmentMode
- personal → profile.displayName, profile.email (bloqueado para menores)
- curriculum_status → curriculum: programName, weekNumber, weekTitle, moduleTitle, lessonTitle, lessonSlug
- El grant NO trae el currículo completo; solo la clase/semana actual.
- Referencia global del programa: /curriculo/llms.txt

## Forma del DTO
{
  "partnerId": string,
  "grantedAt": string,
  "scopes": ("personal" | "curriculum_status")[],
  "profile"?: {
    "displayName"?: string,
    "email"?: string,
    "locale"?: string,
    "enrollmentStatus"?: string,
    "enrollmentMode"?: string
  },
  "curriculum"?: {
    "programName"?: string,
    "weekNumber"?: number | null,
    "weekTitle"?: string,
    "moduleTitle"?: string,
    "lessonTitle"?: string,
    "lessonSlug"?: string
  }
}

## Snippet mínimo
window.addEventListener("message", async (event) => {
  const data = event.data;
  if (!data || data.type !== "iquiti.partner.grant") return;

  const { grantJwt, contextUrl, context, preview } = data;

  if (preview && context) {
    renderStudent(context);
    return;
  }

  if (!grantJwt || !contextUrl) {
    renderWithoutContext();
    return;
  }

  const absoluteUrl = new URL(contextUrl, window.location.origin).toString();
  const res = await fetch(absoluteUrl, {
    headers: { Authorization: \`Bearer \${grantJwt}\` },
  });
  if (!res.ok) {
    renderWithoutContext();
    return;
  }
  renderStudent(await res.json());
});

## Requisitos de integración en Iquiti
- URL del embed HTTPS
- Origen exacto allowlisted (ej. https://app.tudominio.com)
- Probar en sandbox de /partner antes de mandar a revisión

## Entregables
- Listener de grant + fetch de contexto
- Estados: con contexto / sin contexto / error
- Tipado del DTO si el proyecto usa TypeScript
- No inventes scopes ni campos fuera de este contrato
`;
