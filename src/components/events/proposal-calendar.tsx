"use client";

import { ChevronLeft, ChevronRight, Info, X } from "lucide-react";
import { useMemo, useState } from "react";

import {
  BOOKING_WINDOW_DAYS,
  EARLIEST_START,
  LATEST_END,
  MAX_PROPOSED_DATES,
  addDaysToDateKey,
} from "@/modules/events/catalog";

export type CalendarSlotDraft = { date: string; start: string; end: string };

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const monthFormatter = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
const slotFormatter = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function keyToUtc(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, 12));
}

function monthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year!, monthIndex! - 1 + delta, 1, 12));
  return date.toISOString().slice(0, 7);
}

function buildMonthGrid(month: string): (string | null)[] {
  const [year, monthIndex] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year!, monthIndex! - 1, 1, 12));
  const daysInMonth = new Date(Date.UTC(year!, monthIndex!, 0, 12)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function durationLabel(start: string, end: string): string | null {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((value) => value === undefined || Number.isNaN(value))) return null;
  const minutes = eh! * 60 + em! - (sh! * 60 + sm!);
  if (minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function ProposalCalendar({
  todayKey,
  leadDays,
  maxHours,
  kindName,
  initialSlots = [],
}: {
  todayKey: string;
  leadDays: number;
  maxHours: number;
  kindName: string;
  initialSlots?: CalendarSlotDraft[];
}) {
  const minDate = addDaysToDateKey(todayKey, leadDays);
  const maxDate = addDaysToDateKey(todayKey, BOOKING_WINDOW_DAYS);
  const [slots, setSlots] = useState<CalendarSlotDraft[]>(initialSlots);
  const [month, setMonth] = useState(monthKey(initialSlots[0]?.date ?? minDate));
  const [notice, setNotice] = useState<string | null>(null);

  const cells = useMemo(() => buildMonthGrid(month), [month]);
  const canGoBack = month > monthKey(todayKey);
  const canGoForward = month < monthKey(maxDate);

  function toggleDay(dateKey: string) {
    setNotice(null);
    const index = slots.findIndex((slot) => slot.date === dateKey);
    if (index >= 0) {
      setSlots(slots.filter((_, slotIndex) => slotIndex !== index));
      return;
    }
    if (slots.length >= MAX_PROPOSED_DATES) {
      setNotice(`Puedes proponer hasta ${MAX_PROPOSED_DATES} fechas. Quita una para elegir otra.`);
      return;
    }
    const template = slots.at(-1);
    setSlots([...slots, { date: dateKey, start: template?.start ?? "17:00", end: template?.end ?? "19:00" }]);
  }

  function updateSlot(index: number, patch: Partial<CalendarSlotDraft>) {
    setSlots(slots.map((slot, slotIndex) => (slotIndex === index ? { ...slot, ...patch } : slot)));
  }

  return (
    <div className="proposal-calendar">
      <div className="proposal-calendar__disclaimer" role="note">
        <Info aria-hidden />
        <p>
          <strong>Este calendario no muestra la disponibilidad real.</strong> La Utopía puede tener fechas ocupadas
          aunque aquí aparezcan libres. Propón las que mejor te funcionen y el equipo de Iquiti confirmará la fecha
          final al revisar tu propuesta.
        </p>
      </div>

      <div className="proposal-calendar__layout">
        <div className="proposal-calendar__month">
          <div className="proposal-calendar__nav">
            <button
              aria-label="Mes anterior"
              className="proposal-calendar__nav-button"
              disabled={!canGoBack}
              onClick={() => setMonth(shiftMonth(month, -1))}
              type="button"
            >
              <ChevronLeft size={18} />
            </button>
            <strong>{monthFormatter.format(keyToUtc(`${month}-01`))}</strong>
            <button
              aria-label="Mes siguiente"
              className="proposal-calendar__nav-button"
              disabled={!canGoForward}
              onClick={() => setMonth(shiftMonth(month, 1))}
              type="button"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="proposal-calendar__grid">
            {WEEKDAYS.map((weekday) => (
              <span aria-hidden className="proposal-calendar__weekday" key={weekday}>
                {weekday}
              </span>
            ))}
            {cells.map((dateKey, index) => {
              if (!dateKey) return <span aria-hidden className="proposal-calendar__blank" key={`blank-${index}`} />;
              const selectedIndex = slots.findIndex((slot) => slot.date === dateKey);
              const disabled = dateKey < minDate || dateKey > maxDate;
              const isToday = dateKey === todayKey;
              return (
                <button
                  aria-label={`${slotFormatter.format(keyToUtc(dateKey))}${selectedIndex >= 0 ? `, opción ${selectedIndex + 1}` : ""}`}
                  aria-pressed={selectedIndex >= 0}
                  className={[
                    "proposal-calendar__day",
                    selectedIndex >= 0 ? "is-selected" : "",
                    isToday ? "is-today" : "",
                  ].join(" ")}
                  disabled={disabled}
                  key={dateKey}
                  onClick={() => toggleDay(dateKey)}
                  type="button"
                >
                  <span>{Number(dateKey.slice(8))}</span>
                  {selectedIndex >= 0 ? <em>{selectedIndex + 1}</em> : null}
                </button>
              );
            })}
          </div>
          <p className="proposal-calendar__legend">
            Un evento {kindName} se propone con al menos {leadDays} días de anticipación.
          </p>
        </div>

        <div className="proposal-calendar__slots">
          <p className="proposal-calendar__slots-title">
            Tus opciones <span>{slots.length}/{MAX_PROPOSED_DATES}</span>
          </p>
          {slots.length === 0 ? (
            <p className="proposal-calendar__empty">
              Toca hasta {MAX_PROPOSED_DATES} días en el calendario. Dar varias opciones ayuda a encontrar un espacio
              libre más rápido.
            </p>
          ) : (
            <ol className="proposal-calendar__slot-list">
              {slots.map((slot, index) => {
                const tooEarly = slot.date < minDate;
                const duration = durationLabel(slot.start, slot.end);
                return (
                  <li className={`proposal-calendar__slot${tooEarly ? " is-invalid" : ""}`} key={slot.date}>
                    <input name="slotDate" type="hidden" value={slot.date} />
                    <div className="proposal-calendar__slot-head">
                      <span className="proposal-calendar__slot-badge">{index + 1}</span>
                      <strong>{slotFormatter.format(keyToUtc(slot.date))}</strong>
                      <button
                        aria-label={`Quitar opción ${index + 1}`}
                        className="proposal-calendar__slot-remove"
                        onClick={() => toggleDay(slot.date)}
                        type="button"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="proposal-calendar__slot-times">
                      <label>
                        Inicio
                        <input
                          max={LATEST_END}
                          min={EARLIEST_START}
                          name="slotStart"
                          onChange={(event) => updateSlot(index, { start: event.target.value })}
                          required
                          step={900}
                          type="time"
                          value={slot.start}
                        />
                      </label>
                      <label>
                        Término
                        <input
                          max={LATEST_END}
                          min={EARLIEST_START}
                          name="slotEnd"
                          onChange={(event) => updateSlot(index, { end: event.target.value })}
                          required
                          step={900}
                          type="time"
                          value={slot.end}
                        />
                      </label>
                    </div>
                    <small>
                      {tooEarly
                        ? `Esta fecha ya no cumple los ${leadDays} días de anticipación de un evento ${kindName}.`
                        : duration
                          ? `${duration} · incluye montaje y desmontaje (máximo ${maxHours} h)`
                          : "La hora de término debe ser posterior al inicio."}
                    </small>
                  </li>
                );
              })}
            </ol>
          )}
          {notice ? (
            <p className="proposal-calendar__notice" role="status">
              {notice}
            </p>
          ) : null}
          <p className="proposal-calendar__hours">
            Horario del espacio para eventos: {EARLIEST_START} a {LATEST_END}.
          </p>
        </div>
      </div>
    </div>
  );
}
