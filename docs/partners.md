# Partners

Modalidad para partners autorizados: iframes (agentes, oportunidades, formularios de eventos) o plantilla de agente UI-only de Iquiti, con contexto compartido solo tras consentimiento explícito.

## Decisiones

- Rol `partner_developer` (independiente de `developer_administrator`).
- Entidad **Partner** separada del usuario; admin (`administrator` / `developer_administrator`) aprueba antes de liberar a learners.
- Launcher visible en `(app)` si el usuario tiene `student` **o** `instructor`.
- Sin consentimiento → el partner es usable **sin** contexto.
- Auth al tercero: **Context Grant Token (JWT corto) + `postMessage`**; las cookies de sesión de Iquiti nunca salen al iframe.
- Template de agente = **solo UI** en Iquiti; runtime/infra del partner.
- Menores (`profile.isMinor`): pueden abrir el partner **sin** contexto; **no** pueden otorgar scopes de PII hasta `isMinor === false`.

## Arquitectura

```mermaid
sequenceDiagram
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
  IquitiAPI-->>PartnerIframe: DTO filtrado o vacio
```

### Flujo

1. El learner abre el launcher y elige un partner.
2. Ve el modal de consentimiento (scopes) o continúa sin datos.
3. Iquiti crea un grant en DB (`jti`, scopes, TTL) y firma un JWT.
4. Se carga el iframe allowlisted y se envía el grant por `postMessage` con `targetOrigin` exacto.
5. El partner llama a `GET /api/partners/v1/context` con `Authorization: Bearer <grantJwt>`.
6. Iquiti valida el grant (firma, `jti`, no revocado, no expirado) y responde solo los campos autorizados.

## APIs

| Endpoint | Auth | Uso |
| --- | --- | --- |
| `POST /api/partners/grants` | Sesión Iquiti | Emite grant + `embedUrl` + `targetOrigin` |
| `GET /api/partners/v1/context` | Bearer grant | Contexto filtrado por scopes |

JWT v1: HS256 con `PARTNER_GRANT_SECRET` (`iss=iquiti`, `aud=partnerId`, `sub=userId`, `scopes`, `jti`, `exp`).

Scopes v2 (elegibles): `personal`, `curriculum_status`.

Contexto simplificado para partners:
- `profile`: `locale` + inscripción siempre; `displayName`/`email` solo con `personal`
- `curriculum`: semana actual + módulo/clase solo con `curriculum_status` (sin bloque `learning` duplicado)

Grants legacy (`profile.*` / `learning.*`) se mapean al grupo correspondiente.

## Seguridad operativa

- CSP `frame-src` desde `PARTNER_FRAME_SRC_ORIGINS` + validación de `iframeUrl` contra `allowedOrigins` del partner.
- Iframe learner: `sandbox` con scripts/forms/popups/same-origin; sin `allow-top-navigation`.
- Kill-switch: `status = revoked` oculta launcher e invalida grants activos.
- Cookies de sesión: Context API **solo** Bearer grant; create-grant usa sesión Iquiti.

## Variables de entorno

| Variable | Web | Worker | Notas |
| --- | :---: | :---: | --- |
| `PARTNERS_ENABLED` | Sí | Sí | Feature env; también requiere `feature_flags.partners_enabled` |
| `PARTNER_GRANT_SECRET` | Sí | Si partners on | ≥32 chars únicos en producción |
| `PARTNER_FRAME_SRC_ORIGINS` | Sí | No | Orígenes HTTPS allowlisted (espacio/coma) |
| `PARTNER_GRANT_TTL_SECONDS` | Opcional | Opcional | Default `300` |

## Rutas de producto

- Consola partner: `/partner`, `/partner/nuevo`, `/partner/[id]`, `/partner/docs`
- Revisión admin: `/admin/partners`
- Fixtures HTTPS de prueba: `/partner-examples/form.html`, `/partner-examples/agent.html`, `/partner-examples/event.html`

## Código

- Dominio: `src/modules/partners/`
- UI: `src/components/partners/`
- APIs: `src/app/api/partners/`
- Schema: tablas `partners`, `partner_members`, `partner_consent_grants`, `partner_consent_preferences`
