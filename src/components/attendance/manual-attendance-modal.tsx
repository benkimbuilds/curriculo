"use client";

import { Search, UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import {
  recordManualAttendanceAction,
  type ManualAttendanceState,
} from "@/app/(app)/admin/asistencia/actions";

type UserOption = {
  id: string;
  name: string;
  email: string;
};

const initialState: ManualAttendanceState = { status: "idle", message: "" };

export function ManualAttendanceModal({
  branchId,
  branchName,
  todayDate,
}: {
  branchId: string;
  branchName: string;
  todayDate: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<UserOption | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(todayDate);
  const [time, setTime] = useState("");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || selected) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/asistencia/users?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { users?: UserOption[] };
        setResults(data.users ?? []);
      } catch {
        // Aborted or network error
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, selected]);

  function openModal() {
    setOpen(true);
    setSelected(null);
    setQuery("");
    setAttendanceDate(todayDate);
    setTime("");
    setDropdownOpen(true);
    setTimeout(() => inputRef.current?.focus(), 40);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) {
      toast.error("Selecciona una persona de la lista.");
      return;
    }
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await recordManualAttendanceAction(initialState, formData);
      if (result.status === "success") {
        toast.success(result.message);
        setOpen(false);
        setSelected(null);
        setQuery("");
        setAttendanceDate(todayDate);
        setTime("");
      } else if (result.status === "error" && result.message) {
        toast.error(result.message);
      }
    });
  }

  return (
    <>
      <button className="button button--primary" onClick={openModal} type="button">
        <UserPlus size={15} />
        Registrar manual
      </button>

      {open ? (
        <div
          aria-labelledby="manual-attendance-title"
          aria-modal="true"
          className="attendance-modal__backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          role="dialog"
        >
          <div className="attendance-modal">
            <header className="attendance-modal__header">
              <div>
                <h2 id="manual-attendance-title">Registrar asistencia manual</h2>
                <p>{branchName}</p>
              </div>
              <button
                aria-label="Cerrar"
                className="attendance-modal__close"
                onClick={() => setOpen(false)}
                type="button"
              >
                <X size={18} />
              </button>
            </header>

            <form className="attendance-modal__form" onSubmit={handleSubmit}>
              <input name="branchId" type="hidden" value={branchId} />
              <input name="userId" type="hidden" value={selected?.id ?? ""} />

              <div className="attendance-modal__field">
                <label htmlFor="manual-attendance-search">Persona</label>
                {selected ? (
                  <div className="attendance-autocomplete__selected">
                    <div>
                      <strong>{selected.name}</strong>
                      <small>{selected.email}</small>
                    </div>
                    <button
                      aria-label="Cambiar persona"
                      onClick={() => {
                        setSelected(null);
                        setQuery("");
                        setDropdownOpen(true);
                        setTimeout(() => inputRef.current?.focus(), 20);
                      }}
                      type="button"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="attendance-autocomplete">
                    <div className="attendance-autocomplete__input-wrap">
                      <Search aria-hidden size={15} />
                      <input
                        autoComplete="off"
                        id="manual-attendance-search"
                        onChange={(event) => {
                          setQuery(event.target.value);
                          setDropdownOpen(true);
                        }}
                        onFocus={() => setDropdownOpen(true)}
                        placeholder="Busca por nombre o correo…"
                        ref={inputRef}
                        type="text"
                        value={query}
                      />
                    </div>
                    {dropdownOpen ? (
                      <ul className="attendance-autocomplete__list" role="listbox">
                        {loading ? (
                          <li className="attendance-autocomplete__empty">Buscando…</li>
                        ) : results.length > 0 ? (
                          results.map((option) => (
                            <li key={option.id} role="option" aria-selected={false}>
                              <button
                                onClick={() => {
                                  setSelected(option);
                                  setDropdownOpen(false);
                                }}
                                type="button"
                              >
                                <strong>{option.name}</strong>
                                <small>{option.email}</small>
                              </button>
                            </li>
                          ))
                        ) : (
                          <li className="attendance-autocomplete__empty">
                            No encontramos resultados para «{query}».
                          </li>
                        )}
                      </ul>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="attendance-modal__row">
                <label className="attendance-modal__field">
                  Fecha
                  <input
                    name="attendanceDate"
                    onChange={(event) => setAttendanceDate(event.target.value)}
                    required
                    type="date"
                    value={attendanceDate}
                  />
                </label>

                <label className="attendance-modal__field">
                  <span>
                    Hora <small className="attendance-modal__optional">(opcional)</small>
                  </span>
                  <input
                    name="time"
                    onChange={(event) => setTime(event.target.value)}
                    type="time"
                    value={time}
                  />
                </label>
              </div>
              <p className="attendance-modal__hint">
                Si no recuerdas la hora, déjala vacía y se guardará solo con la fecha.
              </p>

              <footer className="attendance-modal__footer">
                <button
                  className="button button--secondary"
                  onClick={() => setOpen(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button className="button button--primary" disabled={pending || !selected} type="submit">
                  {pending ? "Guardando…" : "Guardar asistencia"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
