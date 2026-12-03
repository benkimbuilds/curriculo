import Link from "next/link";

import { PartnerDocsAgentCopy } from "./partner-docs-agent-copy";
import { PartnerDocsArchitectureModal } from "./partner-docs-architecture-modal";

const TOC = [
  { href: "#agente", label: "Soporte a agente de código" },
  { href: "#pasos", label: "Pasos para publicar" },
  { href: "#recibir-grant", label: "Recibir el grant" },
  { href: "#pedir-contexto", label: "Pedir el contexto" },
  { href: "#scopes", label: "Scopes y campos" },
  { href: "#faq", label: "Dudas frecuentes" },
] as const;

const STEPS = [
  {
    n: "1",
    title: "Registra",
    body: "Crea la integración con nombre, URL HTTPS del embed y orígenes permitidos. Guarda en borrador o manda a revisión cuando esté listo.",
  },
  {
    n: "2",
    title: "Prueba",
    body: "Usa el sandbox con contexto demo (Form/JSON). Confirma que tu página escucha el grant y pinta datos solo cuando el learner los autoriza.",
  },
  {
    n: "3",
    title: "Revisión",
    body: "Administración valida orígenes, HTTPS y seguridad del iframe. Hasta entonces no aparece en el launcher de estudiantes.",
  },
  {
    n: "4",
    title: "Publicación",
    body: "Con estado aprobado, el learner abre tu partner desde el launcher, elige scopes (o continúa sin datos) y tu iframe recibe el grant.",
  },
] as const;

const FAQ = [
  {
    q: "¿Por qué no recibo contexto?",
    a: "El learner puede continuar sin compartir datos, el grant puede haber expirado, o pediste scopes que no autorizó. Sin grant válido el endpoint responde vacío o error; tu UI debe seguir usable.",
  },
  {
    q: "¿Las cookies de sesión de Iquiti llegan al iframe?",
    a: "No. Nunca uses la sesión del usuario desde el iframe. Solo el JWT del grant vía postMessage y Authorization: Bearer al Context API.",
  },
  {
    q: "¿Qué orígenes debo registrar?",
    a: "El origen exacto de tu embed (https://app.tudominio.com). La URL del iframe debe coincidir con un origen allowlisted. HTTP no se acepta fuera de demos internas.",
  },
  {
    q: "¿Qué pasa con menores?",
    a: "Pueden abrir el partner, pero no pueden otorgar el scope personal (nombre/email). Locale e inscripción pueden seguir llegando cuando hay grant.",
  },
  {
    q: "¿Cuánto dura el grant?",
    a: "Es de corta vida (por defecto ~5 minutos). Si caduca, el learner debe volver a abrir el partner. No caches el JWT como sesión permanente.",
  },
  {
    q: "Sandbox vs producción",
    a: "En sandbox Iquiti puede enviar context embebido en el mensaje (preview). En producción debes llamar a GET /api/partners/v1/context con el grantJwt.",
  },
  {
    q: "¿El grant trae todo el currículo?",
    a: "No. Solo la semana/clase actual del estudiante. Para el mapa completo del programa usa /curriculo/llms.txt.",
  },
] as const;

export function PartnerDocs() {
  return (
    <div className="app-content app-content--wide partner-console partner-docs">
      <header className="user-directory__header partner-docs__header">
        <div>
          <p className="eyebrow">Partners</p>
          <h1>Documentación</h1>
          <p>Pasos para publicar y cómo consumir el contexto del estudiante.</p>
        </div>
        <div className="partner-docs__header-actions">
          <PartnerDocsArchitectureModal />
          <Link className="button button--ghost" href="/partner">
            Ir a integraciones
          </Link>
        </div>
      </header>

      <div className="partner-docs__layout">
        <nav aria-label="En esta página" className="partner-docs__toc">
          <p className="partner-docs__toc-label">En esta página</p>
          <ol>
            {TOC.map((item) => (
              <li key={item.href}>
                <a href={item.href}>{item.label}</a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="partner-docs__body">
          <section className="partner-docs__section" id="agente">
            <h2>Soporte a agente de código</h2>
            <p className="partner-docs__lead">
              Copia un prompt listo para pegar en Cursor, Claude u otro agente. Incluye el contrato
              del grant, scopes, DTO y un snippet mínimo de integración.
            </p>
            <div className="partner-docs__agent-actions">
              <PartnerDocsAgentCopy />
            </div>
          </section>

          <section className="partner-docs__section" id="pasos">
            <h2>Pasos para publicar</h2>
            <p className="partner-docs__lead">
              El flujo de la consola: registra → prueba → revisión → publicación.
            </p>
            <ol className="partner-docs__steps">
              {STEPS.map((step) => (
                <li key={step.n}>
                  <span aria-hidden="true" className="partner-docs__step-n">
                    {step.n}
                  </span>
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="partner-docs__section" id="recibir-grant">
            <h2>Recibir el grant</h2>
            <p className="partner-docs__lead">
              Iquiti carga tu página en un iframe y envía un <code>postMessage</code> con el JWT.
              Escucha solo mensajes del tipo <code>iquiti.partner.grant</code> y guarda{" "}
              <code>event.origin</code> para responder al parent.
            </p>
            <pre className="partner-docs__code">
              <code>{`window.addEventListener("message", async (event) => {
  const data = event.data;
  if (!data || data.type !== "iquiti.partner.grant") return;

  const { grantJwt, contextUrl, context, preview } = data;
  // En sandbox, \`context\` puede venir embebido (preview).
  // En producción, usa grantJwt + contextUrl.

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
  const dto = await res.json();
  renderStudent(dto);
});`}</code>
            </pre>
            <p className="partner-docs__note">
              Ejemplo vivo:{" "}
              <a href="/partner-examples/event.html" rel="noopener noreferrer" target="_blank">
                /partner-examples/event.html
              </a>
            </p>
          </section>

          <section className="partner-docs__section" id="pedir-contexto">
            <h2>Pedir el contexto</h2>
            <p className="partner-docs__lead">
              Endpoint: <code>GET /api/partners/v1/context</code> con{" "}
              <code>Authorization: Bearer &lt;grantJwt&gt;</code>. No envíes cookies de Iquiti.
            </p>
            <div className="partner-docs__table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Campo del mensaje</th>
                    <th>Uso</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <code>type</code>
                    </td>
                    <td>
                      Siempre <code>iquiti.partner.grant</code>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>grantJwt</code>
                    </td>
                    <td>JWT corto; úsalo solo en el header Bearer</td>
                  </tr>
                  <tr>
                    <td>
                      <code>contextUrl</code>
                    </td>
                    <td>
                      Ruta relativa, normalmente <code>/api/partners/v1/context</code>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>context</code> / <code>preview</code>
                    </td>
                    <td>Solo sandbox/demo; no asumas que existen en producción</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="partner-docs__section" id="scopes">
            <h2>Scopes y campos</h2>
            <p className="partner-docs__lead">
              El learner elige qué compartir. Con cualquier grant válido llegan locale e inscripción
              en <code>profile</code>. Los scopes opcionales agregan PII o posición curricular.
            </p>
            <div className="partner-docs__table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Scope</th>
                    <th>Qué agrega al DTO</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <code>personal</code>
                    </td>
                    <td>
                      <code>profile.displayName</code>, <code>profile.email</code>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <code>curriculum_status</code>
                    </td>
                    <td>
                      <code>curriculum</code>: semana, módulo, clase y <code>lessonSlug</code> actuales
                    </td>
                  </tr>
                  <tr>
                    <td>(baseline)</td>
                    <td>
                      Con grant: <code>profile.locale</code>,{" "}
                      <code>enrollmentStatus</code> / <code>enrollmentMode</code>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <pre className="partner-docs__code">
              <code>{`{
  "partnerId": "…",
  "grantedAt": "2026-03-12T18:00:00.000Z",
  "scopes": ["personal", "curriculum_status"],
  "profile": {
    "displayName": "Ada",
    "email": "ada@example.com",
    "locale": "es-MX",
    "enrollmentStatus": "active",
    "enrollmentMode": "cohort"
  },
  "curriculum": {
    "programName": "Fundamentos web · Iquiti",
    "weekNumber": 3,
    "weekTitle": "…",
    "moduleTitle": "…",
    "lessonTitle": "…",
    "lessonSlug": "…"
  }
}`}</code>
            </pre>
            <p className="partner-docs__note">
              Mapa completo del currículo (no del estudiante):{" "}
              <a href="/curriculo/llms.txt" rel="noopener noreferrer" target="_blank">
                /curriculo/llms.txt
              </a>
            </p>
          </section>

          <section className="partner-docs__section" id="faq">
            <h2>Dudas frecuentes</h2>
            <dl className="partner-docs__faq">
              {FAQ.map((item) => (
                <div key={item.q}>
                  <dt>{item.q}</dt>
                  <dd>{item.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
