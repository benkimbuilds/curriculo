"use client";

import { Braces, GraduationCap } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ArrowLeft, ArrowRight } from "@/components/icons";
import { createPartnerAction, type PartnerActionState } from "@/modules/partners/actions";
import { assertHttpsEmbedUrl } from "@/modules/partners/origins";
import type { PartnerContextDto, PartnerEmbedMode } from "@/modules/partners/types";
import {
  DEMO_CONTEXT_TEMPLATE,
  PartnerDemoContextModal,
} from "./partner-demo-context-modal";
import {
  FieldLabel,
  OriginsField,
  PartnerEmbedModeSelect,
  PartnerIframeSourceField,
} from "./partner-form";

const initialState: PartnerActionState = { status: "idle", message: "" };
const DRAFT_KEY = "iquiti:partner-onboarding-draft:v1";

const STEPS = [
  { id: "registra", n: "1", title: "Registra", detail: "Identidad de tu integración" },
  { id: "prueba", n: "2", title: "Prueba", detail: "Sandbox en tiempo real" },
  { id: "revision", n: "3", title: "Revisión", detail: "Validamos orígenes y seguridad" },
  { id: "publicacion", n: "4", title: "Publicación", detail: "Aparece en el launcher" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

type OnboardingDraft = {
  step: StepId;
  name: string;
  description: string;
  iconUrl: string;
  embedMode: PartnerEmbedMode;
  iframeUrl: string;
  agentTemplateKey: string;
  origins: string[];
};

const EMPTY_DRAFT: OnboardingDraft = {
  step: "registra",
  name: "",
  description: "",
  iconUrl: "",
  embedMode: "iframe",
  iframeUrl: "",
  agentTemplateKey: "",
  origins: [],
};

const SANDBOX =
  "allow-scripts allow-forms allow-popups allow-same-origin allow-popups-to-escape-sandbox";

function resolvePreviewTargetOrigin(url: string): string {
  try {
    if (url.startsWith("/") && !url.startsWith("//")) return window.location.origin;
    return new URL(url).origin;
  } catch {
    return "*";
  }
}

function postDemoContext(
  frame: HTMLIFrameElement | null,
  embedUrl: string,
  context: PartnerContextDto,
) {
  if (!frame?.contentWindow) return;
  const targetOrigin = resolvePreviewTargetOrigin(embedUrl);
  frame.contentWindow.postMessage(
    {
      type: "iquiti.partner.grant",
      grantJwt: "demo-preview-token",
      contextUrl: null,
      preview: true,
      context: {
        ...context,
        grantedAt: new Date().toISOString(),
      },
    },
    targetOrigin === "null" ? "*" : targetOrigin,
  );
}

function isStepId(value: unknown): value is StepId {
  return value === "registra" || value === "prueba" || value === "revision" || value === "publicacion";
}

function isEmbedMode(value: unknown): value is PartnerEmbedMode {
  return value === "iframe" || value === "agent_template";
}

function readDraft(): OnboardingDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    return {
      step: isStepId(parsed.step) ? parsed.step : "registra",
      name: typeof parsed.name === "string" ? parsed.name : "",
      description: typeof parsed.description === "string" ? parsed.description : "",
      iconUrl: typeof parsed.iconUrl === "string" ? parsed.iconUrl : "",
      embedMode: isEmbedMode(parsed.embedMode) ? parsed.embedMode : "iframe",
      iframeUrl: typeof parsed.iframeUrl === "string" ? parsed.iframeUrl : "",
      agentTemplateKey:
        typeof parsed.agentTemplateKey === "string" ? parsed.agentTemplateKey : "",
      origins: Array.isArray(parsed.origins)
        ? parsed.origins.filter((item): item is string => typeof item === "string")
        : [],
    };
  } catch {
    return null;
  }
}

function writeDraft(draft: OnboardingDraft) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

function clearDraft() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(DRAFT_KEY);
}

export function PartnerOnboardingWizard() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<StepId>("registra");
  const [studentView, setStudentView] = useState(false);
  const [studentOpen, setStudentOpen] = useState(false);
  const [demoContextOn, setDemoContextOn] = useState(false);
  const [demoContextOpen, setDemoContextOpen] = useState(false);
  const [demoContext, setDemoContext] = useState<PartnerContextDto>(DEMO_CONTEXT_TEMPLATE);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const studentFrameRef = useRef<HTMLIFrameElement>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [embedMode, setEmbedMode] = useState<PartnerEmbedMode>("iframe");
  const [iframeUrl, setIframeUrl] = useState("");
  const [agentTemplateKey, setAgentTemplateKey] = useState("");
  const [origins, setOrigins] = useState<string[]>([]);
  const [originsSeed, setOriginsSeed] = useState(0);

  const [state, formAction, pending] = useActionState(createPartnerAction, initialState);

  useEffect(() => {
    const draft = readDraft() ?? EMPTY_DRAFT;
    setStep(draft.step === "registra" ? "registra" : "prueba");
    setName(draft.name);
    setDescription(draft.description);
    setIconUrl(draft.iconUrl);
    setEmbedMode(draft.embedMode);
    setIframeUrl(draft.iframeUrl);
    setAgentTemplateKey(draft.agentTemplateKey);
    setOrigins(draft.origins);
    setOriginsSeed((value) => value + 1);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    writeDraft({
      step,
      name,
      description,
      iconUrl,
      embedMode,
      iframeUrl,
      agentTemplateKey,
      origins,
    });
  }, [
    ready,
    step,
    name,
    description,
    iconUrl,
    embedMode,
    iframeUrl,
    agentTemplateKey,
    origins,
  ]);

  useEffect(() => {
    if (state.status === "success") {
      clearDraft();
      toast.success(state.message);
      if (state.partnerId) router.push(`/partner/${state.partnerId}`);
    }
    if (state.status === "error") toast.error(state.message);
  }, [state, router]);

  const canContinueRegistra = name.trim().length >= 2;
  const previewUrl = iframeUrl.trim();
  const previewReady =
    assertHttpsEmbedUrl(previewUrl) ||
    (previewUrl.startsWith("/") && !previewUrl.startsWith("//"));
  const stepIndex = STEPS.findIndex((item) => item.id === step);

  useEffect(() => {
    if (!demoContextOn || !previewReady) return;
    const timer = window.setTimeout(() => {
      if (!studentView) postDemoContext(previewFrameRef.current, previewUrl, demoContext);
      if (studentView && studentOpen) {
        postDemoContext(studentFrameRef.current, previewUrl, demoContext);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    demoContextOn,
    demoContext,
    previewReady,
    previewUrl,
    studentView,
    studentOpen,
    embedMode,
  ]);

  function sendConfiguredDemoContext(context: PartnerContextDto) {
    setDemoContext(context);
    setDemoContextOn(true);
    setDemoContextOpen(false);
    window.setTimeout(() => {
      if (!studentView) postDemoContext(previewFrameRef.current, previewUrl, context);
      else if (studentOpen) postDemoContext(studentFrameRef.current, previewUrl, context);
    }, 50);
    toast.success("Contexto demo enviado al iframe");
  }

  if (!ready) {
    return (
      <div className="partner-console partner-console--onboarding app-content app-content--wide">
        <div className="partner-onboarding__pinned">
          <header className="partner-onboarding__header">
            <p className="eyebrow">Partners</p>
            <h1>Configura tu integración</h1>
            <p>Conecta tu iframe o agente. Tras la aprobación, estará en Iquiti.</p>
          </header>
        </div>
      </div>
    );
  }

  return (
    <div className="partner-console partner-console--onboarding app-content app-content--wide">
      <div className="partner-onboarding__pinned">
        <header className="partner-onboarding__header">
          <p className="eyebrow">Partners</p>
          <h1>Configura tu integración</h1>
          <p>Conecta tu iframe o agente. Tras la aprobación, estará en Iquiti.</p>
        </header>

        <ol className="partner-onboarding__steps">
          {STEPS.map((item, index) => {
            const active = item.id === step;
            const done = index < stepIndex;
            return (
              <li
                className={
                  active
                    ? "partner-onboarding__step is-active"
                    : done
                      ? "partner-onboarding__step is-done"
                      : "partner-onboarding__step"
                }
                key={item.id}
              >
                <span aria-hidden="true" className="partner-onboarding__step-n">
                  {item.n}
                </span>
                <span className="partner-onboarding__step-copy">
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <section className="partner-onboarding__scroll">
        {step === "registra" ? (
          <div className="partner-onboarding__form">
            <p className="partner-form__column-title">Identidad</p>
            <div className="partner-form partner-form--stack">
              <label>
                <span className="partner-form__label-row">Nombre</span>
                <p className="partner-form__hint">
                  Nombre visible de tu integración en Iquiti y en el launcher.
                </p>
                <input
                  onChange={(event) => setName(event.target.value)}
                  required
                  type="text"
                  value={name}
                />
              </label>
              <label>
                <span className="partner-form__label-row">Descripción</span>
                <p className="partner-form__hint">
                  Texto corto que explica qué hace tu integración para estudiantes y mentores.
                </p>
                <textarea
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                  value={description}
                />
              </label>
              <label>
                <span className="partner-form__label-row">URL del icono</span>
                <p className="partner-form__hint">
                  URL pública de la imagen del icono que aparece en la esquina inferior derecha.
                </p>
                <input
                  onChange={(event) => setIconUrl(event.target.value)}
                  type="url"
                  value={iconUrl}
                />
              </label>
              <div className="partner-form__actions">
                <button
                  className="button button--primary"
                  disabled={!canContinueRegistra}
                  onClick={() => setStep("prueba")}
                  type="button"
                >
                  Continuar a prueba
                  <ArrowRight />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {step === "prueba" ? (
          <div className="partner-sandbox">
            <form action={formAction} className="partner-sandbox__config">
              <input name="name" type="hidden" value={name} />
              <input name="description" type="hidden" value={description} />
              <input name="iconUrl" type="hidden" value={iconUrl} />

              <div className="partner-onboarding__form partner-sandbox__form">
                <div className="partner-sandbox__toolbar">
                  <button
                    className="button button--ghost button--small"
                    onClick={() => setStep("registra")}
                    type="button"
                  >
                    <ArrowLeft />
                    Volver
                  </button>
                </div>

                <p className="partner-form__column-title">Embed</p>
                <div className="partner-form partner-form--stack">
                  <label>
                    <FieldLabel help="Iframe: tu UI completa. Plantilla de agente: chrome de Iquiti + tu runtime de chat.">
                      Modalidad
                    </FieldLabel>
                    <PartnerEmbedModeSelect
                      name="embedMode"
                      onChange={(event) => setEmbedMode(event.target.value as PartnerEmbedMode)}
                      value={embedMode}
                    />
                  </label>
                  <PartnerIframeSourceField
                    onChange={setIframeUrl}
                    value={iframeUrl}
                  />
                  <label>
                    <FieldLabel help="Identificador opcional de tu plantilla de agente en tu infraestructura.">
                      Clave de plantilla de agente (opcional)
                    </FieldLabel>
                    <input
                      name="agentTemplateKey"
                      onChange={(event) => setAgentTemplateKey(event.target.value)}
                      type="text"
                      value={agentTemplateKey}
                    />
                  </label>
                  <OriginsField
                    initialOrigins={origins}
                    key={originsSeed}
                    onChange={setOrigins}
                  />
                  <div className="partner-form__actions partner-form__actions--split">
                    <button
                      className="button button--ghost"
                      disabled={pending}
                      name="intent"
                      type="submit"
                      value="save"
                    >
                      Guardar
                    </button>
                    <button
                      className="button button--primary"
                      disabled={pending}
                      name="intent"
                      type="submit"
                      value="submit"
                    >
                      Mandar a revisión
                      <ArrowRight />
                    </button>
                  </div>
                </div>
              </div>
            </form>

            <aside className="partner-sandbox__preview">
              <div className="partner-sandbox__preview-head">
                <div>
                  <p className="eyebrow">Sandbox</p>
                  <h2>{studentView ? "Vista estudiante" : "Vista previa"}</h2>
                </div>
                <div className="partner-sandbox__preview-actions">
                  <button
                    className={
                      studentView
                        ? "partner-sandbox__student-toggle is-active"
                        : "partner-sandbox__student-toggle"
                    }
                    onClick={() => {
                      setStudentView((value) => !value);
                      setStudentOpen(false);
                    }}
                    type="button"
                  >
                    <GraduationCap aria-hidden="true" size={12} strokeWidth={2.2} />
                    {studentView ? "Salir de vista estudiante" : "Ver como estudiante"}
                  </button>
                  <button
                    className={
                      demoContextOn
                        ? "partner-sandbox__student-toggle is-active"
                        : "partner-sandbox__student-toggle"
                    }
                    disabled={!previewReady}
                    onClick={() => setDemoContextOpen(true)}
                    type="button"
                  >
                    <Braces aria-hidden="true" size={12} strokeWidth={2.2} />
                    Contexto de estudiante demo
                  </button>
                </div>
              </div>

              {!studentView ? (
                previewReady ? (
                  <iframe
                    className="partner-sandbox__frame"
                    key={`${iframeUrl}-${embedMode}`}
                    onLoad={() => {
                      if (demoContextOn) {
                        postDemoContext(previewFrameRef.current, previewUrl, demoContext);
                      }
                    }}
                    ref={previewFrameRef}
                    sandbox={SANDBOX}
                    src={iframeUrl.trim()}
                    title={name || "Vista previa partner"}
                  />
                ) : (
                  <div className="partner-sandbox__empty">
                    <p>
                      Escribe una URL HTTPS pública del iframe para ver tu integración aquí en
                      tiempo real.
                    </p>
                  </div>
                )
              ) : (
                <div className="partner-sandbox__student-stage">
                  <div className="partner-sandbox__student-mock">
                    <p className="eyebrow">Iquiti</p>
                    <strong>Área del estudiante</strong>
                    <p>Así verán el acceso en la esquina inferior derecha.</p>
                  </div>
                  {studentOpen && previewReady ? (
                    <div
                      aria-label={name || "Vista estudiante"}
                      className="partner-embed partner-embed--preview"
                      role="dialog"
                    >
                      <div className="partner-embed__chrome partner-embed__chrome--quiet">
                        <a
                          className="partner-embed__quiet-link"
                          href={iframeUrl.trim()}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          Ir a sitio web
                        </a>
                        <button
                          className="partner-embed__quiet-link"
                          onClick={() => toast.message("Gracias. Revisaremos este contenido.")}
                          type="button"
                        >
                          Reportar
                        </button>
                        <button
                          aria-label="Cerrar"
                          className="partner-embed__quiet-close"
                          onClick={() => setStudentOpen(false)}
                          type="button"
                        >
                          Cerrar
                        </button>
                      </div>
                      <iframe
                        className="partner-embed__frame"
                        onLoad={() => {
                          if (demoContextOn) {
                            postDemoContext(studentFrameRef.current, previewUrl, demoContext);
                          }
                        }}
                        ref={studentFrameRef}
                        sandbox={SANDBOX}
                        src={iframeUrl.trim()}
                        title={name || "Vista estudiante"}
                      />
                    </div>
                  ) : null}
                  <div className="partner-launcher partner-launcher--preview">
                    <button
                      aria-label="Abrir integración"
                      className="partner-launcher__fab"
                      disabled={!previewReady}
                      onClick={() => setStudentOpen(true)}
                      type="button"
                    >
                      {iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img alt="" height={28} src={iconUrl} width={28} />
                      ) : (
                        <span>{(name || "P").slice(0, 1)}</span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </aside>
          </div>
        ) : null}
      </section>

      {demoContextOpen ? (
        <PartnerDemoContextModal
          initialContext={demoContext}
          onApply={sendConfiguredDemoContext}
          onCancel={() => setDemoContextOpen(false)}
        />
      ) : null}
    </div>
  );
}
