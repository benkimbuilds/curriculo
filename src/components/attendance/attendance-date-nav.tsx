"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year!, month! - 1, day! + deltaDays, 12));
  return next.toISOString().slice(0, 10);
}

export function AttendanceDateNav({
  selectedDate,
  todayDate,
  branchSlug,
}: {
  selectedDate: string;
  todayDate: string;
  branchSlug?: string;
}) {
  const router = useRouter();
  const isToday = selectedDate === todayDate;

  function goTo(nextDate: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    const params = new URLSearchParams();
    if (branchSlug) params.set("sucursal", branchSlug);
    if (nextDate !== todayDate) params.set("fecha", nextDate);
    const qs = params.toString();
    router.push(qs ? `/admin/asistencia?${qs}` : "/admin/asistencia", { scroll: false });
  }

  return (
    <div className="attendance-date-nav">
      <button
        aria-label="Día anterior"
        className="attendance-date-nav__btn"
        onClick={() => goTo(shiftDateKey(selectedDate, -1))}
        title="Día anterior"
        type="button"
      >
        <ChevronLeft size={16} />
      </button>
      <input
        aria-label="Elegir fecha de asistencia"
        className="attendance-date-nav__input"
        onChange={(event) => goTo(event.target.value)}
        type="date"
        value={selectedDate}
      />
      <button
        aria-label="Día siguiente"
        className="attendance-date-nav__btn"
        onClick={() => goTo(shiftDateKey(selectedDate, 1))}
        title="Día siguiente"
        type="button"
      >
        <ChevronRight size={16} />
      </button>
      {!isToday ? (
        <button
          className="attendance-date-nav__today"
          onClick={() => goTo(todayDate)}
          type="button"
        >
          Hoy
        </button>
      ) : null}
    </div>
  );
}
