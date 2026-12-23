export const EVENT_TIMEZONE = "America/Mexico_City";
export const MAX_PROPOSED_DATES = 3;
export const BOOKING_WINDOW_DAYS = 180;
export const EARLIEST_START = "08:00";
export const LATEST_END = "21:00";

export type EventKind = "puntada" | "trama" | "telar";
export type EventStatus = "submitted" | "changes_requested" | "approved" | "rejected" | "cancelled";

export type EventDetailField = {
  name: string;
  label: string;
  hint?: string;
  placeholder?: string;
  multiline?: boolean;
  required: boolean;
  maxLength: number;
};

export type EventKindDefinition = {
  kind: EventKind;
  name: string;
  tagline: string;
  description: string;
  audience: string;
  examples: string;
  minAttendees: number;
  maxAttendees: number;
  leadDays: number;
  maxHours: number;
  fields: readonly EventDetailField[];
};

export const EVENT_KINDS: readonly EventKindDefinition[] = [
  {
    kind: "puntada",
    name: "Puntada",
    tagline: "Círculo pequeño",
    description: "Un grupo pequeño de Iquiti que se junta a aprender, practicar o construir algo en conjunto.",
    audience: "Hasta 20 personas de la comunidad Iquiti",
    examples: "Círculo de estudio, pair programming, práctica de entrevistas, taller entre pares.",
    minAttendees: 2,
    maxAttendees: 20,
    leadDays: 7,
    maxHours: 4,
    fields: [
      {
        name: "participants",
        label: "¿Quiénes participan?",
        hint: "Tu cohorte, un grupo de estudio, personas interesadas en un tema…",
        placeholder: "Amigas y amigos de Iquiti que quieren hablar sobre experiencias usando AI en su emprendimiento",
        required: true,
        maxLength: 280,
      },
    ],
  },
  {
    kind: "trama",
    name: "Trama",
    tagline: "Encuentro abierto",
    description: "Un evento para invitar a toda la comunidad de Iquiti: charlas, demos o meetups.",
    audience: "De 20 a 80 personas de toda la comunidad Iquiti",
    examples: "Meetup temático, demo day, charla con invitada, proyección y conversatorio.",
    minAttendees: 10,
    maxAttendees: 80,
    leadDays: 14,
    maxHours: 6,
    fields: [
      {
        name: "agenda",
        label: "Agenda tentativa",
        hint: "Bloques de tiempo y qué pasa en cada uno.",
        placeholder: "17:00 Bienvenida · 17:15 Charla · 18:00 Demos · 18:45 Convivencia",
        multiline: true,
        required: true,
        maxLength: 1200,
      },
      {
        name: "speakers",
        label: "Personas que facilitan o presentan",
        placeholder: "Nombre y tema de cada persona",
        multiline: true,
        required: true,
        maxLength: 800,
      },
      {
        name: "promotion",
        label: "¿Cómo lo vas a difundir?",
        hint: "La difusión con la marca Iquiti o Utopía empieza solo después de la aprobación.",
        placeholder: "Canales de la comunidad, redes personales, grupos de la cohorte…",
        multiline: true,
        required: false,
        maxLength: 600,
      },
    ],
  },
  {
    kind: "telar",
    name: "Telar",
    tagline: "Gran evento con aliados",
    description: "Un evento grande, abierto al público, que se teje con instituciones aliadas como SEDECO.",
    audience: "Más de 80 personas, abierto al público en general",
    examples: "Hackatón, feria de proyectos, jornada de empleabilidad, festival de tecnología.",
    minAttendees: 40,
    maxAttendees: 200,
    leadDays: 30,
    maxHours: 10,
    fields: [
      {
        name: "allies",
        label: "Instituciones y aliados",
        hint: "Por ejemplo SEDECO, universidades, colectivos u organizaciones sociales.",
        placeholder: "SEDECO (difusión y registro), Colectivo X (mentoría)…",
        multiline: true,
        required: true,
        maxLength: 800,
      },
      {
        name: "allyContact",
        label: "Contacto principal del aliado",
        placeholder: "Nombre, cargo y correo",
        required: false,
        maxLength: 200,
      },
      {
        name: "impact",
        label: "Objetivo e impacto esperado",
        placeholder: "¿Qué cambia para la comunidad después de este evento?",
        multiline: true,
        required: true,
        maxLength: 1000,
      },
      {
        name: "agenda",
        label: "Agenda tentativa",
        multiline: true,
        required: true,
        maxLength: 1500,
      },
      {
        name: "logistics",
        label: "Logística",
        hint: "Registro de asistentes, montaje, desmontaje, voluntariado y seguridad.",
        multiline: true,
        required: true,
        maxLength: 1200,
      },
      {
        name: "supportRequested",
        label: "Apoyo que pides a Iquiti",
        placeholder: "Espacio, difusión, mentoras, equipo de audio…",
        multiline: true,
        required: false,
        maxLength: 800,
      },
    ],
  },
];

export const EVENT_FORMATS = [
  { value: "taller", label: "Taller" },
  { value: "charla", label: "Charla o conversatorio" },
  { value: "circulo", label: "Círculo de estudio" },
  { value: "meetup", label: "Meetup" },
  { value: "hackaton", label: "Hackatón o jornada de construcción" },
  { value: "proyeccion", label: "Proyección" },
  { value: "feria", label: "Feria o muestra de proyectos" },
  { value: "otro", label: "Otro" },
] as const;

export const EVENT_NEEDS = [
  { value: "mesas", label: "Mesas y sillas" },
  { value: "proyector", label: "Proyector o pantalla" },
  { value: "audio", label: "Audio y micrófono" },
  { value: "internet", label: "Internet para asistentes" },
  { value: "corriente", label: "Contactos y extensiones" },
  { value: "pizarron", label: "Pizarrón o rotafolio" },
] as const;

export type EventRule = { title: string; body: string };

export const EVENT_RULES: readonly EventRule[] = [
  {
    title: "Siempre gratuito",
    body: "Sin cobro de entrada, cooperaciones obligatorias, venta de productos ni registros de pago. La Utopía es un espacio público.",
  },
  {
    title: "Abierto e incluyente",
    body: "Cualquier persona de la comunidad puede participar, sin discriminación por ningún motivo. Si hay cupo limitado, el registro es por orden de llegada.",
  },
  {
    title: "Sin proselitismo",
    body: "No se permiten actividades de promoción política, religiosa ni comercial dentro del evento.",
  },
  {
    title: "Cuida el espacio y el mobiliario",
    body: "Deja todo como lo encontraste: limpio, acomodado y sin daños. No pegues nada en muros ni muevas mobiliario fijo sin autorización.",
  },
  {
    title: "Respeta horarios y aforo",
    body: "Montaje, evento y desmontaje suceden dentro del horario aprobado y sin rebasar la capacidad del área asignada.",
  },
  {
    title: "Alimentos con responsabilidad",
    body: "Solo en las áreas permitidas y llevándote tu basura. No se permiten bebidas alcohólicas ni sustancias.",
  },
  {
    title: "Seguridad primero",
    body: "Las rutas de evacuación siempre libres. Las personas menores de edad asisten acompañadas.",
  },
  {
    title: "Tú eres responsable",
    body: "Quien propone el evento debe estar presente de principio a fin y es el enlace con el equipo de Iquiti.",
  },
];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  submitted: "En revisión",
  changes_requested: "Necesita ajustes",
  approved: "Aprobado",
  rejected: "No aprobado",
  cancelled: "Cancelado",
};

export const EVENT_STATUS_TONES: Record<EventStatus, "neutral" | "good" | "warm" | "alert" | "info"> = {
  submitted: "info",
  changes_requested: "warm",
  approved: "good",
  rejected: "alert",
  cancelled: "neutral",
};

export function getEventKind(kind: string | null | undefined): EventKindDefinition | undefined {
  return EVENT_KINDS.find((definition) => definition.kind === kind);
}

export function eventFormatLabel(value: string): string {
  return EVENT_FORMATS.find((format) => format.value === value)?.label ?? value;
}

export function eventNeedLabel(value: string): string {
  return EVENT_NEEDS.find((need) => need.value === value)?.label ?? value;
}

export function canProposerEdit(status: EventStatus): boolean {
  return status === "submitted" || status === "changes_requested";
}

/** YYYY-MM-DD for the given instant in the event time zone. */
export function toZonedDateKey(date: Date, timeZone = EVENT_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** HH:MM (24h) for the given instant in the event time zone. */
export function toZonedTime(date: Date, timeZone = EVENT_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day! + days, 12));
  return date.toISOString().slice(0, 10);
}

/** Converts a wall-clock date and time in `timeZone` into a UTC instant. */
export function zonedDateTimeToUtc(dateKey: string, time: string, timeZone = EVENT_TIMEZONE): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const asUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(asUtc));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const zonedAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(asUtc - (zonedAsUtc - asUtc));
}

export function earliestProposalDateKey(kind: EventKindDefinition, now = new Date()): string {
  return addDaysToDateKey(toZonedDateKey(now), kind.leadDays);
}

export function latestProposalDateKey(now = new Date()): string {
  return addDaysToDateKey(toZonedDateKey(now), BOOKING_WINDOW_DAYS);
}

const longDateFormatter = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: EVENT_TIMEZONE,
});

export function formatEventSlot(startsAt: Date, endsAt: Date): { date: string; time: string } {
  return {
    date: longDateFormatter.format(startsAt),
    time: `${toZonedTime(startsAt)} – ${toZonedTime(endsAt)}`,
  };
}
