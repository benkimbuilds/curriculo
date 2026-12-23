import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { toZonedDateKey, toZonedTime } from "@/modules/events/catalog";
import type { CalendarSlot } from "@/modules/events/service";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const monthFormatter = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });

export function shiftMonthKey(month: string, delta: number): string {
  const [year, monthIndex] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, monthIndex! - 1 + delta, 1, 12)).toISOString().slice(0, 7);
}

export function AdminMonthCalendar({
  month,
  todayKey,
  slots,
  hrefForMonth,
}: {
  month: string;
  todayKey: string;
  slots: readonly CalendarSlot[];
  hrefForMonth: (month: string) => string;
}) {
  const [year, monthIndex] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year!, monthIndex! - 1, 1, 12));
  const daysInMonth = new Date(Date.UTC(year!, monthIndex!, 0, 12)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);

  const byDay = new Map<string, CalendarSlot[]>();
  for (const slot of slots) {
    const key = toZonedDateKey(slot.startsAt);
    byDay.set(key, [...(byDay.get(key) ?? []), slot]);
  }

  return (
    <div className="admin-event-calendar">
      <div className="admin-event-calendar__nav">
        <Link aria-label="Mes anterior" className="proposal-calendar__nav-button" href={hrefForMonth(shiftMonthKey(month, -1))}>
          <ChevronLeft size={18} />
        </Link>
        <strong>{monthFormatter.format(first)}</strong>
        <Link aria-label="Mes siguiente" className="proposal-calendar__nav-button" href={hrefForMonth(shiftMonthKey(month, 1))}>
          <ChevronRight size={18} />
        </Link>
      </div>
      <div className="admin-event-calendar__grid">
        {WEEKDAYS.map((weekday) => (
          <span className="proposal-calendar__weekday" key={weekday}>
            {weekday}
          </span>
        ))}
        {cells.map((dateKey, index) => {
          if (!dateKey) return <span className="admin-event-calendar__blank" key={`blank-${index}`} />;
          const daySlots = byDay.get(dateKey) ?? [];
          const confirmed = daySlots.filter((slot) => slot.confirmed);
          const overlapping = confirmed.length > 0 && daySlots.length > confirmed.length;
          return (
            <div
              className={[
                "admin-event-calendar__day",
                dateKey === todayKey ? "is-today" : "",
                overlapping ? "has-overlap" : "",
              ].join(" ")}
              key={dateKey}
            >
              <span className="admin-event-calendar__number">{Number(dateKey.slice(8))}</span>
              {daySlots.slice(0, 3).map((slot) => (
                <Link
                  className={`admin-event-calendar__chip${slot.confirmed ? " is-confirmed" : ""}`}
                  href={`/admin/encuentros/${slot.proposalId}`}
                  key={slot.dateId}
                  title={`${slot.title} · ${toZonedTime(slot.startsAt)}–${toZonedTime(slot.endsAt)}`}
                >
                  <span>{toZonedTime(slot.startsAt)}</span> {slot.title}
                </Link>
              ))}
              {daySlots.length > 3 ? <small>+{daySlots.length - 3} más</small> : null}
            </div>
          );
        })}
      </div>
      <p className="admin-event-calendar__legend">
        <span className="admin-event-calendar__chip is-confirmed">Confirmado</span>
        <span className="admin-event-calendar__chip">Opción en revisión</span>
        <span>Este calendario solo refleja encuentros de la plataforma; no está sincronizado con la agenda de la Utopía.</span>
      </p>
    </div>
  );
}
