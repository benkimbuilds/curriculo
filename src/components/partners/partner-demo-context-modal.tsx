"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, Copy } from "lucide-react";

import { resolveCurriculumSnapshot } from "@/modules/partners/curriculum-snapshot";
import { sanitizeScopes, type PartnerContextDto } from "@/modules/partners/types";
import { FieldLabel } from "./partner-form";
import {
  groupsFromContext,
  scopesFromGroups,
  visiblePartnerScopeGroups,
} from "./partner-scope-groups";

const CURRICULUM_LLMS_PATH = "/curriculo/llms.txt";
const DEMO_WEEK = 3;
const DEMO_WEEK_SNAPSHOT = resolveCurriculumSnapshot(DEMO_WEEK);

const TABS = [
  { id: "scopes", label: "Scopes" },
  { id: "perfil", label: "Perfil" },
  { id: "curriculum", label: "Currículo" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export const DEMO_CONTEXT_TEMPLATE: PartnerContextDto = {
  partnerId: "demo-partner",
  grantedAt: new Date().toISOString(),
  scopes: scopesFromGroups({ includePersonal: true, includeCurriculumStatus: true }),
  profile: {
    displayName: "Alex Demo",
    locale: "es-MX",
    email: "alex.demo@iquiti.mx",
    enrollmentStatus: "active",
    enrollmentMode: "self_paced",
  },
  curriculum: {
    programName: DEMO_WEEK_SNAPSHOT?.programName ?? "Fundamentos web · Iquiti",
    weekNumber: DEMO_WEEK_SNAPSHOT?.weekNumber ?? DEMO_WEEK,
    weekTitle: DEMO_WEEK_SNAPSHOT?.weekTitle ?? `Semana ${DEMO_WEEK}`,
    moduleTitle: DEMO_WEEK_SNAPSHOT?.moduleTitle,
    lessonTitle: DEMO_WEEK_SNAPSHOT?.lessonTitle,
    lessonSlug: DEMO_WEEK_SNAPSHOT?.lessonSlug,
  },
};

type Draft = {
  includePersonal: boolean;
  includeCurriculumStatus: boolean;
  displayName: string;
  locale: string;
  email: string;
  enrollmentStatus: string;
  enrollmentMode: string;
  programName: string;
  weekNumber: string;
  weekTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  lessonSlug: string;
};

type PreviewPayload = {
  type: "iquiti.partner.grant";
  grantJwt: string;
  contextUrl: null;
  preview: true;
  context: PartnerContextDto;
};

function toDraft(context: PartnerContextDto): Draft {
  const demoCurriculum = DEMO_CONTEXT_TEMPLATE.curriculum!;
  const curriculum = context.curriculum ?? demoCurriculum;
  const groups = groupsFromContext({
    scopes: context.scopes,
    hasCurriculum: context.curriculum !== undefined,
    hasPersonalData: Boolean(context.profile?.displayName || context.profile?.email),
  });
  return {
    includePersonal: groups.includePersonal,
    includeCurriculumStatus: groups.includeCurriculumStatus,
    displayName: context.profile?.displayName || DEMO_CONTEXT_TEMPLATE.profile?.displayName || "",
    locale: context.profile?.locale || DEMO_CONTEXT_TEMPLATE.profile?.locale || "es-MX",
    email: context.profile?.email || DEMO_CONTEXT_TEMPLATE.profile?.email || "",
    enrollmentStatus:
      context.profile?.enrollmentStatus || DEMO_CONTEXT_TEMPLATE.profile?.enrollmentStatus || "active",
    enrollmentMode:
      context.profile?.enrollmentMode || DEMO_CONTEXT_TEMPLATE.profile?.enrollmentMode || "self_paced",
    programName: curriculum.programName || demoCurriculum.programName || "",
    weekNumber: String(curriculum.weekNumber ?? demoCurriculum.weekNumber ?? 3),
    weekTitle: curriculum.weekTitle || demoCurriculum.weekTitle || "",
    moduleTitle: curriculum.moduleTitle || demoCurriculum.moduleTitle || "",
    lessonTitle: curriculum.lessonTitle || demoCurriculum.lessonTitle || "",
    lessonSlug: curriculum.lessonSlug || demoCurriculum.lessonSlug || "",
  };
}

function curriculumDefaultsFromWeek(weekNumber: number) {
  const snapshot = resolveCurriculumSnapshot(weekNumber);
  if (!snapshot) return null;
  return {
    programName: snapshot.programName,
    weekNumber: String(snapshot.weekNumber),
    weekTitle: snapshot.weekTitle,
    moduleTitle: snapshot.moduleTitle ?? "",
    lessonTitle: snapshot.lessonTitle ?? "",
    lessonSlug: snapshot.lessonSlug ?? "",
  };
}

function buildContext(draft: Draft): PartnerContextDto {
  const weekNumber = Number.parseInt(draft.weekNumber, 10);
  const snapshot = Number.isFinite(weekNumber) ? resolveCurriculumSnapshot(weekNumber) : null;
  const scopes = scopesFromGroups({
    includePersonal: draft.includePersonal,
    includeCurriculumStatus: draft.includeCurriculumStatus,
  });
  const dto: PartnerContextDto = {
    partnerId: "demo-partner",
    grantedAt: new Date().toISOString(),
    scopes,
  };

  if (scopes.length === 0) return dto;

  dto.profile = {
    locale: draft.locale || "es-MX",
    enrollmentStatus: draft.enrollmentStatus || undefined,
    enrollmentMode: draft.enrollmentMode || undefined,
  };
  if (draft.includePersonal) {
    dto.profile.displayName = draft.displayName;
    dto.profile.email = draft.email;
  }

  if (draft.includeCurriculumStatus) {
    dto.curriculum = {
      programName: draft.programName || snapshot?.programName || undefined,
      weekNumber: Number.isFinite(weekNumber) ? weekNumber : null,
      weekTitle: draft.weekTitle || snapshot?.weekTitle || undefined,
      moduleTitle: draft.moduleTitle || snapshot?.moduleTitle || undefined,
      lessonTitle: draft.lessonTitle || snapshot?.lessonTitle || undefined,
      lessonSlug: draft.lessonSlug || snapshot?.lessonSlug || undefined,
    };
  }

  return dto;
}

function buildPreviewPayload(context: PartnerContextDto): PreviewPayload {
  return {
    type: "iquiti.partner.grant",
    grantJwt: "demo-preview-token",
    contextUrl: null,
    preview: true,
    context,
  };
}

function stringifyPayload(context: PartnerContextDto): string {
  return JSON.stringify(buildPreviewPayload(context), null, 2);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asNumberOrNull(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function parseContextFromJson(text: string): { context: PartnerContextDto } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: "JSON inválido." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "El JSON debe ser un objeto." };
  }

  const root = parsed as Record<string, unknown>;
  const contextValue =
    root.context && typeof root.context === "object" && !Array.isArray(root.context)
      ? (root.context as Record<string, unknown>)
      : root;

  const rawScopes = Array.isArray(contextValue.scopes) ? contextValue.scopes : [];
  const scopes = sanitizeScopes(
    rawScopes.filter((scope): scope is string => typeof scope === "string"),
    false,
  );

  const profileRaw =
    contextValue.profile && typeof contextValue.profile === "object" && !Array.isArray(contextValue.profile)
      ? (contextValue.profile as Record<string, unknown>)
      : undefined;
  const learningRaw =
    contextValue.learning && typeof contextValue.learning === "object" && !Array.isArray(contextValue.learning)
      ? (contextValue.learning as Record<string, unknown>)
      : undefined;
  const curriculumRaw =
    contextValue.curriculum && typeof contextValue.curriculum === "object" && !Array.isArray(contextValue.curriculum)
      ? (contextValue.curriculum as Record<string, unknown>)
      : undefined;

  const parsedContext: PartnerContextDto = {
    partnerId: asString(contextValue.partnerId) || "demo-partner",
    grantedAt: asString(contextValue.grantedAt) || new Date().toISOString(),
    scopes,
  };

  if (profileRaw || learningRaw) {
    parsedContext.profile = {
      displayName: asString(profileRaw?.displayName),
      locale: asString(profileRaw?.locale) || asString(learningRaw?.locale),
      email: asString(profileRaw?.email),
      enrollmentStatus:
        asString(profileRaw?.enrollmentStatus) || asString(learningRaw?.enrollmentStatus),
      enrollmentMode: asString(profileRaw?.enrollmentMode) || asString(learningRaw?.enrollmentMode),
    };
  }

  if (curriculumRaw || learningRaw) {
    parsedContext.curriculum = {
      programName: asString(curriculumRaw?.programName),
      weekNumber:
        asNumberOrNull(curriculumRaw?.weekNumber) ?? asNumberOrNull(learningRaw?.currentWeek),
      weekTitle: asString(curriculumRaw?.weekTitle),
      moduleTitle: asString(curriculumRaw?.moduleTitle),
      lessonTitle: asString(curriculumRaw?.lessonTitle),
      lessonSlug: asString(curriculumRaw?.lessonSlug),
    };
  }

  return { context: buildContext(toDraft(parsedContext)) };
}

export function PartnerDemoContextModal({
  initialContext,
  onCancel,
  onApply,
}: {
  initialContext?: PartnerContextDto;
  onCancel: () => void;
  onApply: (context: PartnerContextDto) => void;
}) {
  const template = useMemo(() => initialContext ?? DEMO_CONTEXT_TEMPLATE, [initialContext]);
  const [draft, setDraft] = useState<Draft>(() => toDraft(template));
  const [tab, setTab] = useState<TabId>("scopes");
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(() => stringifyPayload(buildContext(toDraft(template))));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [curriculumLlmsUrl, setCurriculumLlmsUrl] = useState(CURRICULUM_LLMS_PATH);
  const [copiedLlmsUrl, setCopiedLlmsUrl] = useState(false);

  useEffect(() => {
    setCurriculumLlmsUrl(`${window.location.origin}${CURRICULUM_LLMS_PATH}`);
  }, []);

  async function copyCurriculumLlmsUrl() {
    try {
      await navigator.clipboard.writeText(curriculumLlmsUrl);
      setCopiedLlmsUrl(true);
      window.setTimeout(() => setCopiedLlmsUrl(false), 1600);
    } catch {
      setCopiedLlmsUrl(false);
    }
  }

  const formContext = useMemo(() => buildContext(draft), [draft]);
  const canSend = !jsonError;

  function enterJsonMode() {
    setJsonText(stringifyPayload(formContext));
    setJsonError(null);
    setJsonMode(true);
  }

  function exitJsonMode() {
    const parsed = parseContextFromJson(jsonText);
    if ("error" in parsed) {
      setJsonError(parsed.error);
      return;
    }
    setDraft(toDraft(parsed.context));
    setJsonError(null);
    setJsonMode(false);
  }

  function handleJsonChange(value: string) {
    setJsonText(value);
    const parsed = parseContextFromJson(value);
    if ("error" in parsed) {
      setJsonError(parsed.error);
      return;
    }
    setJsonError(null);
    setDraft(toDraft(parsed.context));
  }

  function restoreTemplate() {
    const nextDraft = toDraft(DEMO_CONTEXT_TEMPLATE);
    setDraft(nextDraft);
    setTab("scopes");
    setJsonText(stringifyPayload(buildContext(nextDraft)));
    setJsonError(null);
    setJsonMode(false);
  }

  function handleApply() {
    if (jsonMode) {
      const parsed = parseContextFromJson(jsonText);
      if ("error" in parsed) {
        setJsonError(parsed.error);
        return;
      }
      onApply(parsed.context);
      return;
    }
    onApply(formContext);
  }

  function toggleGroup(groupId: "personal" | "curriculum_status") {
    setDraft((current) => {
      if (groupId === "personal") {
        return { ...current, includePersonal: !current.includePersonal };
      }
      return { ...current, includeCurriculumStatus: !current.includeCurriculumStatus };
    });
  }

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => {
      if (key === "weekNumber" && typeof value === "string") {
        const weekNumber = Number.parseInt(value, 10);
        const defaults = Number.isFinite(weekNumber) ? curriculumDefaultsFromWeek(weekNumber) : null;
        if (defaults) return { ...current, ...defaults };
      }
      return { ...current, [key]: value };
    });
  }

  return (
    <div
      aria-labelledby="partner-demo-context-title"
      aria-modal="true"
      className="partner-consent"
      role="dialog"
    >
      <div className="partner-consent__card partner-demo-context">
        <div className="partner-demo-context__title-row">
          <div className="partner-demo-context__title-copy">
            <p className="eyebrow">Sandbox</p>
            <h2 id="partner-demo-context-title">Contexto de estudiante demo</h2>
          </div>
          <button className="partner-demo-context__restore" onClick={restoreTemplate} type="button">
            Restaurar template
          </button>
        </div>
        <p className="partner-demo-context__lead">
          Ajusta el template por pestañas. Empieza con datos de ejemplo y solo cambia lo que
          necesites probar.
        </p>

        {!jsonMode ? (
          <div className="partner-demo-context__tabs" role="tablist" aria-label="Secciones de contexto">
            {TABS.map((item) => (
              <button
                aria-selected={tab === item.id}
                className={tab === item.id ? "is-active" : undefined}
                key={item.id}
                onClick={() => setTab(item.id)}
                role="tab"
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="partner-demo-context__panel" role="tabpanel">
          {jsonMode ? (
            <div className="partner-demo-context__json">
              <p className="partner-demo-context__json-hint">
                Edita el payload de <code>postMessage</code>. Los cambios válidos se sincronizan con
                el formulario.
              </p>
              <textarea
                aria-invalid={Boolean(jsonError)}
                aria-label="Payload JSON del contexto"
                className={
                  jsonError
                    ? "partner-demo-context__json-editor is-invalid"
                    : "partner-demo-context__json-editor"
                }
                onChange={(event) => handleJsonChange(event.target.value)}
                spellCheck={false}
                value={jsonText}
              />
              {jsonError ? <p className="partner-demo-context__json-error">{jsonError}</p> : null}
            </div>
          ) : null}

          {!jsonMode && tab === "scopes" ? (
            <ul className="partner-consent__scopes">
              {visiblePartnerScopeGroups().map((group) => {
                const checked =
                  group.id === "personal" ? draft.includePersonal : draft.includeCurriculumStatus;
                return (
                  <li key={group.id}>
                    <label>
                      <input
                        checked={checked}
                        onChange={() => toggleGroup(group.id)}
                        type="checkbox"
                      />
                      <span>
                        <FieldLabel help={group.help}>
                          <strong>{group.label}</strong>
                        </FieldLabel>
                        <small>{group.detail}</small>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {!jsonMode && tab === "perfil" ? (
            <div className="partner-demo-context__fields">
              <label>
                Nombre
                <input
                  disabled={!draft.includePersonal}
                  onChange={(event) => update("displayName", event.target.value)}
                  type="text"
                  value={draft.displayName}
                />
              </label>
              <label>
                Locale
                <input
                  onChange={(event) => update("locale", event.target.value)}
                  type="text"
                  value={draft.locale}
                />
              </label>
              <label className="partner-demo-context__full">
                Email
                <input
                  disabled={!draft.includePersonal}
                  onChange={(event) => update("email", event.target.value)}
                  type="email"
                  value={draft.email}
                />
              </label>
              <label>
                Estado de inscripción
                <input
                  onChange={(event) => update("enrollmentStatus", event.target.value)}
                  type="text"
                  value={draft.enrollmentStatus}
                />
              </label>
              <label>
                Modo de inscripción
                <input
                  onChange={(event) => update("enrollmentMode", event.target.value)}
                  type="text"
                  value={draft.enrollmentMode}
                />
              </label>
            </div>
          ) : null}

          {!jsonMode && tab === "curriculum" ? (
            <div className="partner-demo-context__curriculum">
              <div className="partner-demo-context__llms-note">
                <Bot aria-hidden="true" size={14} strokeWidth={2.1} />
                <div className="partner-demo-context__llms-copy">
                  <p>
                    Si quieres consultar el contexto global del currículo, usa este link para una
                    referencia más completa:
                  </p>
                  <div className="partner-demo-context__llms-link-row">
                    <a href={curriculumLlmsUrl} rel="noreferrer" target="_blank">
                      {curriculumLlmsUrl}
                    </a>
                    <button
                      aria-label={copiedLlmsUrl ? "Link copiado" : "Copiar link"}
                      className="partner-demo-context__llms-copy-btn"
                      onClick={() => {
                        void copyCurriculumLlmsUrl();
                      }}
                      title={copiedLlmsUrl ? "Copiado" : "Copiar"}
                      type="button"
                    >
                      <Copy aria-hidden="true" size={13} strokeWidth={2.2} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="partner-demo-context__fields">
                <label className="partner-demo-context__full">
                  Programa
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    onChange={(event) => update("programName", event.target.value)}
                    type="text"
                    value={draft.programName}
                  />
                </label>
                <label>
                  Semana actual
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    min={1}
                    onChange={(event) => update("weekNumber", event.target.value)}
                    type="number"
                    value={draft.weekNumber}
                  />
                </label>
                <label>
                  Título de semana
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    onChange={(event) => update("weekTitle", event.target.value)}
                    type="text"
                    value={draft.weekTitle}
                  />
                </label>
                <label className="partner-demo-context__full">
                  Módulo
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    onChange={(event) => update("moduleTitle", event.target.value)}
                    type="text"
                    value={draft.moduleTitle}
                  />
                </label>
                <label className="partner-demo-context__full">
                  Clase / lección
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    onChange={(event) => update("lessonTitle", event.target.value)}
                    type="text"
                    value={draft.lessonTitle}
                  />
                </label>
                <label className="partner-demo-context__full">
                  Slug de lección
                  <input
                    disabled={!draft.includeCurriculumStatus}
                    onChange={(event) => update("lessonSlug", event.target.value)}
                    title="Se rellena solo al cambiar la semana; puedes editarlo después."
                    type="text"
                    value={draft.lessonSlug}
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>

        <div className="partner-demo-context__footer">
          <div className="partner-demo-context__mode-toggle" role="group" aria-label="Modo de edición">
            <button
              aria-pressed={!jsonMode}
              className={!jsonMode ? "is-active" : undefined}
              onClick={() => {
                if (jsonMode) exitJsonMode();
              }}
              type="button"
            >
              Form
            </button>
            <button
              aria-pressed={jsonMode}
              className={jsonMode ? "is-active" : undefined}
              onClick={() => {
                if (!jsonMode) enterJsonMode();
              }}
              type="button"
            >
              JSON
            </button>
          </div>
          <div className="partner-consent__actions">
            <button className="button button--ghost" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button
              className="button button--primary"
              disabled={!canSend}
              onClick={handleApply}
              type="button"
            >
              Enviar contexto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
