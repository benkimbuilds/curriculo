import { describe, expect, it } from "vitest";

import { addDaysToDateKey, toZonedDateKey, toZonedTime, zonedDateTimeToUtc } from "./catalog";
import { parseEventProposal } from "./validation";

const NOW = new Date("2027-01-10T18:00:00Z");

function baseForm(overrides: Record<string, string | string[]> = {}): FormData {
  const values: Record<string, string | string[]> = {
    kind: "puntada",
    title: "Círculo de JavaScript",
    summary: "Repasamos juntos los ejercicios de la semana cuatro y resolvemos dudas en parejas.",
    format: "circulo",
    expectedAttendees: "8",
    detail_participants: "Mi cohorte",
    needs: ["mesas", "proyector", "inventado"],
    rulesAccepted: "on",
    slotDate: ["2027-01-20"],
    slotStart: ["17:00"],
    slotEnd: ["19:00"],
    ...overrides,
  };
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) formData.append(key, item);
  }
  return formData;
}

describe("event time helpers", () => {
  it("converts Mexico City wall-clock time to UTC and back", () => {
    const instant = zonedDateTimeToUtc("2027-03-05", "17:30");
    expect(instant.toISOString()).toBe("2027-03-05T23:30:00.000Z");
    expect(toZonedDateKey(instant)).toBe("2027-03-05");
    expect(toZonedTime(instant)).toBe("17:30");
  });

  it("adds days across month boundaries", () => {
    expect(addDaysToDateKey("2027-01-28", 7)).toBe("2027-02-04");
  });
});

describe("parseEventProposal", () => {
  it("accepts a valid small-circle proposal and drops unknown needs", () => {
    const result = parseEventProposal(baseForm(), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.needs).toEqual(["mesas", "proyector"]);
    expect(result.value.details).toEqual({ participants: "Mi cohorte" });
    expect(result.value.slots[0]?.startsAt.toISOString()).toBe("2027-01-20T23:00:00.000Z");
  });

  it("requires accepting the space rules", () => {
    const form = baseForm();
    form.delete("rulesAccepted");
    expect(parseEventProposal(form, NOW)).toMatchObject({ ok: false });
  });

  it("enforces the lead time of each event kind", () => {
    const result = parseEventProposal(baseForm({ slotDate: ["2027-01-14"] }), NOW);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("7 días") });
  });

  it("enforces attendee bounds per kind", () => {
    const result = parseEventProposal(baseForm({ expectedAttendees: "60" }), NOW);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("cambia el tipo") });
  });

  it("requires the fields specific to the large-event form", () => {
    const result = parseEventProposal(
      baseForm({ kind: "telar", expectedAttendees: "120", slotDate: ["2027-03-01"] }),
      NOW,
    );
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("Instituciones y aliados") });
  });

  it("rejects more than three dates, repeated days and out-of-hours slots", () => {
    expect(
      parseEventProposal(
        baseForm({
          slotDate: ["2027-01-20", "2027-01-21", "2027-01-22", "2027-01-23"],
          slotStart: ["17:00", "17:00", "17:00", "17:00"],
          slotEnd: ["19:00", "19:00", "19:00", "19:00"],
        }),
        NOW,
      ),
    ).toMatchObject({ ok: false });
    expect(
      parseEventProposal(
        baseForm({ slotDate: ["2027-01-20", "2027-01-20"], slotStart: ["10:00", "17:00"], slotEnd: ["12:00", "19:00"] }),
        NOW,
      ),
    ).toMatchObject({ ok: false, message: expect.stringContaining("día distinto") });
    expect(parseEventProposal(baseForm({ slotEnd: ["22:00"] }), NOW)).toMatchObject({ ok: false });
    expect(parseEventProposal(baseForm({ slotStart: ["10:00"], slotEnd: ["15:00"] }), NOW)).toMatchObject({
      ok: false,
      message: expect.stringContaining("4 horas"),
    });
  });
});
