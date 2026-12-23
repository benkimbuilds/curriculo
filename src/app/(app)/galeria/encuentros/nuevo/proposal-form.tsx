"use client";

import { Send } from "lucide-react";
import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FilterSelect } from "@/components/filter-controls";
import { ProposalCalendar } from "@/components/events/proposal-calendar";
import {
  EVENT_FORMATS,
  EVENT_KINDS,
  EVENT_NEEDS,
  EVENT_RULES,
  getEventKind,
  type EventKind,
} from "@/modules/events/catalog";

import { createEventProposalAction, type EventActionState } from "../actions";

const initialState: EventActionState = { status: "idle", message: "" };

export function ProposalForm({
  branches,
  initialKind,
  todayKey,
}: {
  branches: readonly { slug: string; name: string }[];
  initialKind: EventKind;
  todayKey: string;
}) {
  const [state, formAction, pending] = useActionState(createEventProposalAction, initialState);
  const [kind, setKind] = useState<EventKind>(initialKind);
  const definition = getEventKind(kind)!;

  useEffect(() => {
    if (state.status === "error" && state.message) toast.error(state.message);
  }, [state]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form className="form-stack proposal-form" onSubmit={submit}>
      <section className="proposal-form__section">
        <header>
          <span className="proposal-form__step">1</span>
          <div>
            <h2>¿Qué tan grande es tu encuentro?</h2>
          </div>
        </header>
        <div className="event-kind-picker" role="radiogroup">
          {EVENT_KINDS.map((option) => (
            <label className={`event-kind-option event-kind-option--${option.kind}`} key={option.kind}>
              <input
                checked={kind === option.kind}
                name="kind"
                onChange={() => setKind(option.kind)}
                type="radio"
                value={option.kind}
              />
              <span className="event-kind-option__name">{option.name}</span>
              <span className="event-kind-option__tagline">{option.tagline}</span>
              <span className="event-kind-option__audience">{option.audience}</span>
              <span className="event-kind-option__meta">
                {option.leadDays} días de anticipación · hasta {option.maxHours} h
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="proposal-form__section">
        <header>
          <span className="proposal-form__step">2</span>
          <div>
            <h2>Cuéntanos la idea</h2>
            <p>{definition.examples}</p>
          </div>
        </header>
        <div className="proposal-form__field">
          <span className="proposal-form__field-label">Sede</span>
          <FilterSelect
            className="proposal-form__select"
            defaultValue={branches[0]?.slug ?? ""}
            label="Sede"
            name="branchSlug"
            options={branches.map((branch) => ({ value: branch.slug, label: branch.name }))}
            required
          />
        </div>
        <label>
          Nombre del evento
          <input maxLength={140} minLength={5} name="title" placeholder="Noche de demos de la cohorte" required />
        </label>
        <div className="proposal-form__row">
          <div className="proposal-form__field">
            <span className="proposal-form__field-label">Formato</span>
            <FilterSelect
              className="proposal-form__select"
              defaultValue=""
              label="Formato"
              name="format"
              options={EVENT_FORMATS}
              placeholder="Elige una opción"
              required
            />
          </div>
          <label>
            Personas que esperas
            <input
              key={kind}
              max={definition.maxAttendees}
              min={definition.minAttendees}
              name="expectedAttendees"
              placeholder={`${definition.minAttendees} a ${definition.maxAttendees}`}
              required
              type="number"
            />
          </label>
        </div>
        <label>
          ¿De qué trata y por qué suma a la comunidad?
          <textarea
            maxLength={1500}
            minLength={30}
            name="summary"
            placeholder="Qué va a pasar, qué se llevan quienes asistan y por qué es buena idea hacerlo en Iquiti."
            required
            rows={4}
          />
        </label>
        {definition.fields.map((field) => (
          <label key={`${kind}-${field.name}`}>
            {field.label}
            {field.required ? null : <span className="proposal-form__optional"> (opcional)</span>}
            {field.multiline ? (
              <textarea
                maxLength={field.maxLength}
                name={`detail_${field.name}`}
                placeholder={field.placeholder}
                required={field.required}
                rows={3}
              />
            ) : (
              <input
                maxLength={field.maxLength}
                name={`detail_${field.name}`}
                placeholder={field.placeholder}
                required={field.required}
              />
            )}
            {field.hint ? <small>{field.hint}</small> : null}
          </label>
        ))}
      </section>

      <section className="proposal-form__section">
        <header>
          <span className="proposal-form__step">3</span>
          <div>
            <h2>¿Qué necesitas del espacio?</h2>
            <p>Lo usamos para preparar el área. Lo que no marques, lo traes tú o no hace falta.</p>
          </div>
        </header>
        <div className="proposal-form__needs">
          {EVENT_NEEDS.map((need) => (
            <label className="choice-chip" key={need.value}>
              <input name="needs" type="checkbox" value={need.value} /> {need.label}
            </label>
          ))}
        </div>
      </section>

      <section className="proposal-form__section">
        <header>
          <span className="proposal-form__step">4</span>
          <div>
            <h2>Propón tus fechas</h2>
            <p>Elige hasta 3 opciones, en orden de preferencia.</p>
          </div>
        </header>
        <ProposalCalendar
          kindName={definition.name}
          leadDays={definition.leadDays}
          maxHours={definition.maxHours}
          todayKey={todayKey}
        />
      </section>

      <section className="proposal-form__section">
        <header>
          <span className="proposal-form__step">5</span>
          <div>
            <h2>Acuerdos del espacio</h2>
            <p>Así cuidamos la Utopía entre todas las personas.</p>
          </div>
        </header>
        <ul className="event-rules event-rules--compact">
          {EVENT_RULES.map((rule) => (
            <li key={rule.title}>
              <strong>{rule.title}.</strong> {rule.body}
            </li>
          ))}
        </ul>
        <label className="check-label">
          <input name="rulesAccepted" required type="checkbox" />
          <span>
            Acepto los acuerdos del espacio y me hago responsable de que el evento los cumpla de principio a fin.
          </span>
        </label>
      </section>

      <div className="proposal-form__actions">
        <button className="button button--primary" disabled={pending} type="submit">
          <Send size={16} /> {pending ? "Enviando…" : "Enviar propuesta"}
        </button>
        <small>Te avisaremos por correo cuando el equipo la revise.</small>
      </div>
    </form>
  );
}
