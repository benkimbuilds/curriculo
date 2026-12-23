import {
  EARLIEST_START,
  EVENT_FORMATS,
  EVENT_NEEDS,
  LATEST_END,
  MAX_PROPOSED_DATES,
  earliestProposalDateKey,
  getEventKind,
  latestProposalDateKey,
  zonedDateTimeToUtc,
  type EventKind,
  type EventKindDefinition,
} from "./catalog";

export type ProposedSlot = { startsAt: Date; endsAt: Date };

export type ParsedEventProposal = {
  branchSlug?: string;
  kind: EventKind;
  title: string;
  summary: string;
  format: string;
  expectedAttendees: number;
  details: Record<string, string>;
  needs: string[];
  slots: ProposedSlot[];
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; message: string };

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function minutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour! * 60 + minute!;
}

export function parseProposedSlots(
  formData: FormData,
  kind: EventKindDefinition,
  now = new Date(),
): ValidationResult<ProposedSlot[]> {
  const dates = formData.getAll("slotDate").map((value) => String(value).trim());
  const starts = formData.getAll("slotStart").map((value) => String(value).trim());
  const ends = formData.getAll("slotEnd").map((value) => String(value).trim());

  if (dates.length === 0) {
    return { ok: false, message: "Elige al menos una fecha en el calendario." };
  }
  if (dates.length > MAX_PROPOSED_DATES) {
    return { ok: false, message: `Puedes proponer hasta ${MAX_PROPOSED_DATES} fechas.` };
  }

  const earliest = earliestProposalDateKey(kind, now);
  const latest = latestProposalDateKey(now);
  const seen = new Set<string>();
  const slots: ProposedSlot[] = [];

  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index]!;
    const start = starts[index] ?? "";
    const end = ends[index] ?? "";
    const label = `Opción ${index + 1}`;

    if (!DATE_KEY.test(date) || !TIME.test(start) || !TIME.test(end)) {
      return { ok: false, message: `${label}: completa la fecha y el horario.` };
    }
    if (seen.has(date)) {
      return { ok: false, message: "Cada opción debe ser un día distinto." };
    }
    seen.add(date);
    if (date < earliest) {
      return {
        ok: false,
        message: `${label}: un evento ${kind.name} necesita al menos ${kind.leadDays} días de anticipación.`,
      };
    }
    if (date > latest) {
      return { ok: false, message: `${label}: solo recibimos propuestas para los próximos 6 meses.` };
    }
    if (start < EARLIEST_START || end > LATEST_END) {
      return {
        ok: false,
        message: `${label}: el horario debe estar entre ${EARLIEST_START} y ${LATEST_END}, incluyendo montaje y desmontaje.`,
      };
    }
    const duration = minutes(end) - minutes(start);
    if (duration < 30) {
      return { ok: false, message: `${label}: la hora de término debe ser al menos 30 minutos después del inicio.` };
    }
    if (duration > kind.maxHours * 60) {
      return { ok: false, message: `${label}: un evento ${kind.name} dura como máximo ${kind.maxHours} horas.` };
    }

    slots.push({ startsAt: zonedDateTimeToUtc(date, start), endsAt: zonedDateTimeToUtc(date, end) });
  }

  return { ok: true, value: slots };
}

export function parseEventProposal(formData: FormData, now = new Date()): ValidationResult<ParsedEventProposal> {
  const kind = getEventKind(text(formData, "kind"));
  if (!kind) return { ok: false, message: "Elige el tipo de evento." };

  if (formData.get("rulesAccepted") !== "on") {
    return { ok: false, message: "Para enviar tu propuesta necesitas aceptar las reglas del espacio." };
  }

  const title = text(formData, "title");
  if (title.length < 5 || title.length > 140) {
    return { ok: false, message: "El nombre del evento debe tener entre 5 y 140 caracteres." };
  }

  const summary = text(formData, "summary");
  if (summary.length < 30 || summary.length > 1500) {
    return { ok: false, message: "Cuéntanos de qué trata el evento en al menos 30 caracteres (máximo 1500)." };
  }

  const format = text(formData, "format");
  if (!EVENT_FORMATS.some((option) => option.value === format)) {
    return { ok: false, message: "Elige el formato del evento." };
  }

  const expectedAttendees = Number.parseInt(text(formData, "expectedAttendees"), 10);
  if (
    !Number.isInteger(expectedAttendees) ||
    expectedAttendees < kind.minAttendees ||
    expectedAttendees > kind.maxAttendees
  ) {
    return {
      ok: false,
      message: `Un evento ${kind.name} es para ${kind.minAttendees} a ${kind.maxAttendees} personas. Si esperas otra cantidad, cambia el tipo de evento.`,
    };
  }

  const details: Record<string, string> = {};
  for (const field of kind.fields) {
    const value = text(formData, `detail_${field.name}`);
    if (field.required && !value) {
      return { ok: false, message: `Completa el campo «${field.label}».` };
    }
    if (value.length > field.maxLength) {
      return { ok: false, message: `«${field.label}» admite hasta ${field.maxLength} caracteres.` };
    }
    if (value) details[field.name] = value;
  }

  const allowedNeeds = new Set<string>(EVENT_NEEDS.map((need) => need.value));
  const needs = [...new Set(formData.getAll("needs").map(String))].filter((need) => allowedNeeds.has(need));

  const slots = parseProposedSlots(formData, kind, now);
  if (!slots.ok) return slots;

  const branchSlug = text(formData, "branchSlug") || undefined;

  return {
    ok: true,
    value: {
      branchSlug,
      kind: kind.kind,
      title,
      summary,
      format,
      expectedAttendees,
      details,
      needs,
      slots: slots.value,
    },
  };
}

export function parseMessageBody(formData: FormData): ValidationResult<string> {
  const body = text(formData, "body");
  if (body.length < 1) return { ok: false, message: "Escribe un mensaje antes de enviarlo." };
  if (body.length > 2000) return { ok: false, message: "El mensaje admite hasta 2000 caracteres." };
  return { ok: true, value: body };
}
