/** Diagrama de secuencia (mismo contrato que docs/partners.md). */
export const PARTNER_ARCHITECTURE_MERMAID = `sequenceDiagram
  participant Learner
  participant Launcher
  participant IquitiAPI
  participant GrantDB
  participant PartnerIframe

  Learner->>Launcher: Abre partner
  Launcher->>Learner: Modal consentimiento scopes
  Learner->>Launcher: Acepta o Continuar sin datos
  Launcher->>IquitiAPI: POST /api/partners/grants
  IquitiAPI->>GrantDB: Crea grant jti scopes TTL
  IquitiAPI-->>Launcher: grantJwt + embedUrl
  Launcher->>PartnerIframe: Carga iframe allowlisted sandbox
  Launcher->>PartnerIframe: postMessage grantJwt targetOrigin
  PartnerIframe->>IquitiAPI: GET /api/partners/v1/context Bearer grant
  IquitiAPI->>GrantDB: Valida jti scopes no revocado
  IquitiAPI-->>PartnerIframe: DTO filtrado o vacio`;

export const PARTNER_ARCHITECTURE_IMAGE_PATH = "/images/partner-architecture.svg?v=2";

export const PARTNER_ARCHITECTURE_SUMMARY = [
  "El learner abre el launcher y elige un partner.",
  "Ve el modal de consentimiento (scopes) o continúa sin datos.",
  "Iquiti crea un grant en DB (jti, scopes, TTL) y firma un JWT.",
  "Se carga el iframe allowlisted y se envía el grant por postMessage con targetOrigin exacto.",
  "El partner llama a GET /api/partners/v1/context con Authorization: Bearer <grantJwt>.",
  "Iquiti valida el grant (firma, jti, no revocado, no expirado) y responde solo los campos autorizados.",
] as const;
