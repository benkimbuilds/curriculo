"use client";

import { ChevronDown, CircleHelp, X } from "lucide-react";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ArrowRight } from "@/components/icons";
import {
  createPartnerAction,
  updatePartnerAction,
  type PartnerActionState,
} from "@/modules/partners/actions";
import { normalizeOrigin } from "@/modules/partners/origins";
import type { PartnerEmbedMode, PartnerRecord } from "@/modules/partners/types";

const initialState: PartnerActionState = { status: "idle", message: "" };

export function FieldLabel({
  children,
  help,
}: {
  children: ReactNode;
  help: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  function placeTip() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 260;
    const left = Math.min(rect.left, window.innerWidth - width - 12);
    setCoords({ top: rect.bottom + 8, left: Math.max(12, left) });
    setOpen(true);
  }

  return (
    <span className="partner-form__label-row">
      <span>{children}</span>
      <button
        aria-label={help}
        className="partner-form__help"
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          placeTip();
        }}
        onFocus={placeTip}
        onMouseEnter={placeTip}
        onMouseLeave={() => setOpen(false)}
        ref={buttonRef}
        type="button"
      >
        <CircleHelp aria-hidden="true" size={14} strokeWidth={2} />
      </button>
      {mounted && open
        ? createPortal(
            <span
              className="partner-form__help-tip is-open"
              role="tooltip"
              style={{ top: coords.top, left: coords.left }}
            >
              {help}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

const EMBED_MODE_OPTIONS: { value: PartnerEmbedMode; label: string }[] = [
  { value: "iframe", label: "Iframe" },
  { value: "agent_template", label: "Plantilla de agente (UI Iquiti)" },
];

export type IframeSourceMode = "url" | "tag";

export function extractIframeSrc(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) return trimmed;

  const quoted = trimmed.match(/\bsrc\s*=\s*(["'])(.*?)\1/i);
  if (quoted?.[2]) return quoted[2].trim();

  const unquoted = trimmed.match(/\bsrc\s*=\s*([^\s>]+)/i);
  return unquoted?.[1]?.replace(/^["']|["']$/g, "").trim() || null;
}

export function PartnerEmbedModeSelect({
  className = "",
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "children">) {
  return (
    <span className={`partner-form__select ${className}`.trim()}>
      <select {...props}>
        {EMBED_MODE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="partner-form__select-chevron" size={16} />
    </span>
  );
}

export function PartnerIframeSourceField({
  value,
  onChange,
  defaultValue,
  name = "iframeUrl",
  required = true,
}: {
  value?: string;
  onChange?: (url: string) => void;
  defaultValue?: string;
  name?: string;
  required?: boolean;
}) {
  const isControlled = value !== undefined;
  const [mode, setMode] = useState<IframeSourceMode>("url");
  const [urlDraft, setUrlDraft] = useState(defaultValue ?? value ?? "");
  const [tagDraft, setTagDraft] = useState("");

  const resolvedUrl = isControlled ? value : urlDraft;
  const parsedFromTag = mode === "tag" ? extractIframeSrc(tagDraft) : null;
  const showTagHint = mode === "tag" && tagDraft.trim().length > 0 && !parsedFromTag;

  useEffect(() => {
    if (!isControlled) return;
    if (mode === "url") setUrlDraft(value);
  }, [isControlled, mode, value]);

  function commitUrl(next: string) {
    if (!isControlled) setUrlDraft(next);
    onChange?.(next);
  }

  function handleUrlChange(next: string) {
    commitUrl(next);
  }

  function handleTagChange(next: string) {
    setTagDraft(next);
    commitUrl(extractIframeSrc(next) ?? "");
  }

  function switchMode(next: IframeSourceMode) {
    setMode(next);
    if (next === "tag" && !tagDraft.trim() && resolvedUrl) {
      setTagDraft(
        `<iframe src="${resolvedUrl}" title="Partner embed" style="width:100%;height:640px;border:0;"></iframe>`,
      );
    }
  }

  return (
    <div className="partner-form__iframe-source partner-form__field">
      <span className="partner-form__field-label">
        <span className="partner-form__iframe-source-head">
          <FieldLabel help="Pega la URL HTTPS pública o un tag <iframe> completo. Extraemos el src automáticamente.">
            URL del iframe / runtime
          </FieldLabel>
          <div className="partner-form__segmented" role="group" aria-label="Formato de entrada">
            <button
              className={mode === "url" ? "is-active" : undefined}
              onClick={() => switchMode("url")}
              type="button"
            >
              URL
            </button>
            <button
              className={mode === "tag" ? "is-active" : undefined}
              onClick={() => switchMode("tag")}
              type="button"
            >
              Tag
            </button>
          </div>
        </span>
      </span>

      <input name={name} type="hidden" value={resolvedUrl} />

      {mode === "url" ? (
        <input
          onChange={(event) => handleUrlChange(event.target.value)}
          placeholder="https://tu-dominio.com/embed"
          required={required}
          type="url"
          value={resolvedUrl}
        />
      ) : (
        <>
          <textarea
            aria-invalid={showTagHint || undefined}
            onChange={(event) => handleTagChange(event.target.value)}
            placeholder='<iframe src="https://tu-dominio.com/embed" title="Partner"></iframe>'
            required={required && !parsedFromTag}
            rows={4}
            value={tagDraft}
          />
          {showTagHint ? (
            <p className="partner-form__origin-hint">
              No encontramos un atributo src válido en el tag.
            </p>
          ) : null}
          {parsedFromTag ? (
            <p className="partner-form__iframe-source-resolved">
              src detectado: <code>{parsedFromTag}</code>
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

export function OriginsField({
  initialOrigins,
  onChange,
}: {
  initialOrigins: string[];
  onChange?: (origins: string[]) => void;
}) {
  const [origins, setOrigins] = useState(() => initialOrigins.filter(Boolean));
  const [draft, setDraft] = useState("");

  const normalizedDraft = useMemo(() => normalizeOrigin(draft.trim()), [draft]);
  const alreadyAdded = Boolean(normalizedDraft && origins.includes(normalizedDraft));
  const canAdd = Boolean(normalizedDraft) && !alreadyAdded;
  const showHint = draft.trim().length > 0 && !normalizedDraft;

  function commitOrigins(next: string[]) {
    setOrigins(next);
    onChange?.(next);
  }

  function addOrigin() {
    if (!normalizedDraft || alreadyAdded) return;
    commitOrigins([...origins, normalizedDraft]);
    setDraft("");
  }

  function removeOrigin(index: number) {
    commitOrigins(origins.filter((_, i) => i !== index));
  }

  return (
    <div className="partner-form__field partner-form__origins">
      <span className="partner-form__field-label">
        <FieldLabel help="Dominios HTTPS públicos permitidos para el iframe. Ejemplo: https://tu-dominio.com (sin localhost).">
          Orígenes permitidos
        </FieldLabel>
      </span>
      <input name="allowedOrigins" type="hidden" value={origins.join("\n")} />
      <div className="partner-form__origin-composer">
        <input
          aria-describedby={showHint ? "partner-origin-hint" : undefined}
          aria-label="Nuevo origen HTTPS"
          autoComplete="url"
          className="partner-form__origin-input"
          inputMode="url"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addOrigin();
            }
          }}
          placeholder="https://tu-dominio.com"
          type="url"
          value={draft}
        />
        <button
          className="partner-form__origin-add"
          disabled={!canAdd}
          onClick={addOrigin}
          type="button"
        >
          Agregar
        </button>
      </div>
      {showHint ? (
        <p className="partner-form__origin-hint" id="partner-origin-hint">
          Debe ser una URL HTTPS pública (sin localhost).
        </p>
      ) : null}
      {alreadyAdded ? (
        <p className="partner-form__origin-hint">Ese origen ya está en la lista.</p>
      ) : null}
      {origins.length > 0 ? (
        <ul className="partner-form__origin-list">
          {origins.map((origin, index) => (
            <li key={origin}>
              <code className="partner-form__origin-chip">{origin}</code>
              <button
                aria-label={`Quitar ${origin}`}
                className="partner-form__origin-remove"
                onClick={() => removeOrigin(index)}
                type="button"
              >
                <X aria-hidden="true" size={14} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PartnerForm({ partner }: { partner?: PartnerRecord }) {
  const router = useRouter();
  const action = partner ? updatePartnerAction : createPartnerAction;
  const [state, formAction, pending] = useActionState(action, initialState);

  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      if (!partner && state.partnerId) router.push(`/partner/${state.partnerId}`);
    }
    if (statusIsError(state)) toast.error(state.message);
  }, [state, partner, router]);

  return (
    <form action={formAction} className="partner-form">
      {partner ? <input name="partnerId" type="hidden" value={partner.id} /> : null}

      <div className="partner-form__grid">
        <div className="partner-form__column">
          <p className="partner-form__column-title">Identidad</p>
          <label>
            <FieldLabel help="Nombre visible de tu integración en Iquiti y en el launcher.">
              Nombre
            </FieldLabel>
            <input defaultValue={partner?.name ?? ""} name="name" required type="text" />
          </label>
          <label>
            <FieldLabel help="Texto corto que explica qué hace tu integración para estudiantes y mentores.">
              Descripción
            </FieldLabel>
            <textarea defaultValue={partner?.description ?? ""} name="description" rows={4} />
          </label>
          <label>
            <FieldLabel help="URL pública de la imagen del icono que aparece en la esquina inferior derecha.">
              URL del icono
            </FieldLabel>
            <input defaultValue={partner?.iconUrl ?? ""} name="iconUrl" type="url" />
          </label>
        </div>

        <div className="partner-form__column">
          <p className="partner-form__column-title">Embed</p>
          <label>
            <FieldLabel help="Iframe: tu UI completa. Plantilla de agente: chrome de Iquiti + tu runtime de chat.">
              Modalidad
            </FieldLabel>
            <PartnerEmbedModeSelect
              defaultValue={partner?.embedMode ?? "iframe"}
              name="embedMode"
            />
          </label>
          <PartnerIframeSourceField defaultValue={partner?.iframeUrl ?? ""} />
          <label>
            <FieldLabel help="Identificador opcional de tu plantilla de agente en tu infraestructura.">
              Clave de plantilla de agente (opcional)
            </FieldLabel>
            <input
              defaultValue={partner?.agentTemplateKey ?? ""}
              name="agentTemplateKey"
              type="text"
            />
          </label>
          <OriginsField initialOrigins={partner?.allowedOrigins ?? []} />
        </div>
      </div>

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
        {(!partner || partner.status === "draft" || partner.status === "revoked") ? (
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
        ) : null}
      </div>
    </form>
  );
}

function statusIsError(state: PartnerActionState): boolean {
  return state.status === "error";
}
