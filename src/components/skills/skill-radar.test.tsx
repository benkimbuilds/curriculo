import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { compareSkillResults } from "@/modules/skills/scoring";
import { skills } from "@/modules/skills/taxonomy";
import type { SkillResults } from "@/modules/skills/types";

import { LearnerSkillProfile } from "./learner-skill-profile";
import { radarLabelPlacement, radarPoint, radarRing, radarSector } from "./radar-geometry";
import { formatSkillDelta, SkillBreakdown, SkillGrowth, SkillSummary } from "./skill-breakdown";
import { SkillMapCard } from "./skill-map-card";
import { SkillRadar } from "./skill-radar";

function resultsWith(scores: Partial<Record<string, number>>): SkillResults {
  return {
    skills: skills.map(({ id }) => ({ skillId: id, score: scores[id] ?? 0 })),
    technical: 10,
    soft: 20,
    overall: 13,
  };
}

const baseline = resultsWith({ tooling: 40, "html-css": 80 });
const final = { ...resultsWith({ tooling: 90, "html-css": 80, javascript: 100 }), technical: 60, soft: 20, overall: 47 };

describe("radar geometry", () => {
  it("starts at the top and goes clockwise", () => {
    expect(radarPoint(0, 12, 100)).toEqual({ x: 200, y: 46 });
    expect(radarPoint(3, 12, 100)).toEqual({ x: 304, y: 150 });
    expect(radarPoint(6, 12, 100)).toEqual({ x: 200, y: 254 });
    expect(radarPoint(9, 12, 50)).toEqual({ x: 148, y: 150 });
  });

  it("keeps every score on the chart", () => {
    expect(radarPoint(4, 12, 0)).toEqual({ x: 200, y: 150 });
    expect(radarPoint(0, 12, 140)).toEqual(radarPoint(0, 12, 100));
    expect(radarPoint(0, 12, -5)).toEqual(radarPoint(0, 12, 0));
  });

  it("draws rings and the soft-skill sector from the same vertices", () => {
    expect(radarRing(12, 1).split(" ")).toHaveLength(12);
    const sector = radarSector(8, 11, 12).split(" ");
    expect(sector).toHaveLength(7);
    expect(sector[0]).toBe("200,150");
    const outer = radarRing(12, 1).split(" ");
    expect(sector.slice(2, 6)).toEqual(outer.slice(8, 12));
  });

  it("grows labels away from the chart and inside its box", () => {
    expect(radarLabelPlacement(0, 12)).toMatchObject({ horizontal: "center", vertical: "bottom" });
    expect(radarLabelPlacement(3, 12)).toMatchObject({ horizontal: "start", vertical: "middle" });
    expect(radarLabelPlacement(6, 12)).toMatchObject({ horizontal: "center", vertical: "top" });
    expect(radarLabelPlacement(9, 12)).toMatchObject({ horizontal: "end", vertical: "middle" });
    for (let index = 0; index < 12; index += 1) {
      const placement = radarLabelPlacement(index, 12);
      expect(placement.left, `axis ${index}`).toBeGreaterThan(0);
      expect(placement.left, `axis ${index}`).toBeLessThan(100);
      expect(placement.top, `axis ${index}`).toBeGreaterThan(0);
      expect(placement.top, `axis ${index}`).toBeLessThan(100);
      expect(placement.maxWidth, `axis ${index}`).toBeGreaterThanOrEqual(20);
    }
  });
});

describe("skill radar", () => {
  it("plots the starting point alone", () => {
    const html = renderToStaticMarkup(<SkillRadar baseline={baseline} />);
    expect(html.match(/skill-radar__series--current/g)).toHaveLength(1);
    expect(html).not.toContain("skill-radar__series--before");
    expect(html).not.toContain("Al inicio");
    expect(html).toContain("Terminal, Git y GitHub: 40;");
    for (const skill of skills) expect(html).toContain(`>${skill.shortLabel}</span>`);
  });

  it("draws the starting point under the final profile", () => {
    const html = renderToStaticMarkup(<SkillRadar baseline={baseline} final={final} />);
    expect(html.indexOf("skill-radar__series--before")).toBeGreaterThan(-1);
    expect(html.indexOf("skill-radar__series--before")).toBeLessThan(html.indexOf("skill-radar__series--current"));
    expect(html).toContain("Al inicio");
    expect(html).toContain("Al terminar");
    expect(html).toContain("Terminal, Git y GitHub: de 40 a 90;");
  });
});

describe("skill breakdown", () => {
  it("formats growth with a sign", () => {
    expect([12, 0, -3].map(formatSkillDelta)).toEqual(["+12", "0", "−3"]);
  });

  it("lists every skill with its level and the weeks that develop it", () => {
    const html = renderToStaticMarkup(<SkillBreakdown baseline={baseline} />);
    expect(html.match(/class="skill-row"/g)).toHaveLength(12);
    expect(html).toContain("Sólido");
    expect(html).toContain("Por descubrir");
    expect(html).toContain("Lo trabajas en las semanas 3, 5, 6 y 12.");
    expect(html).toContain("Lo trabajas en la semana 7.");
    expect(html).not.toContain("skill-row__delta");
  });

  it("shows where each skill started once there is a final diagnostic", () => {
    const html = renderToStaticMarkup(<SkillBreakdown baseline={baseline} dense final={final} />);
    expect(html).toContain('<span class="skill-row__delta is-growth">+50</span>');
    expect(html).toContain('<span class="skill-row__delta">0</span>');
    expect(html).not.toContain("Lo trabajas en");
    const summary = renderToStaticMarkup(<SkillSummary baseline={baseline} final={final} />);
    expect(summary).toContain("+34 desde el inicio");
    expect(summary).toContain("0 desde el inicio");
  });

  it("can show a single category without its group heading", () => {
    const html = renderToStaticMarkup(<SkillBreakdown baseline={baseline} category="soft" dense />);
    expect(html).not.toContain("Habilidades blandas");
    expect(html).not.toContain("Habilidades técnicas");
    expect(html).toContain("Resolución de problemas");
    expect(html).not.toContain("Terminal, Git y GitHub");
    expect(html.match(/class="skill-row"/g)).toHaveLength(4);
  });
});

describe("skill growth", () => {
  it("headlines the skills that grew the most, largest first", () => {
    const html = renderToStaticMarkup(<SkillGrowth comparison={compareSkillResults(baseline, final)} />);
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html.indexOf("JavaScript y lógica de programación")).toBeLessThan(html.indexOf("Terminal, Git y GitHub"));
    expect(html).toContain("<em>+100</em>");
    expect(html).toContain("De 40 a 90");
    expect(html).not.toContain("HTML, CSS y accesibilidad");
  });

  it("stays out of the way when nothing grew", () => {
    expect(renderToStaticMarkup(<SkillGrowth comparison={compareSkillResults(final, baseline)} />)).toBe("");
    expect(renderToStaticMarkup(<SkillGrowth comparison={compareSkillResults(baseline, baseline)} />)).toBe("");
  });
});

describe("skill map card", () => {
  it("shows the starting point during the program", () => {
    const html = renderToStaticMarkup(<SkillMapCard baseline={baseline} />);
    expect(html).toContain("es tu punto de partida");
    expect(html).toContain('href="/diagnostico/resultado"');
    expect(html).not.toContain('href="/diagnostico"');
    expect(html).not.toContain("skill-radar__series--before");
  });

  it("invites to the final diagnostic once the program is completed", () => {
    const html = renderToStaticMarkup(<SkillMapCard baseline={baseline} finalOpen />);
    expect(html).toContain("Terminaste el programa.");
    expect(html).toContain('href="/diagnostico"');
    expect(html).not.toContain("Al terminar el programa verás");
  });

  it("shows the growth after the final diagnostic", () => {
    const html = renderToStaticMarkup(<SkillMapCard baseline={baseline} final={final} />);
    expect(html).toContain("+34 desde tu");
    expect(html).toContain("skill-radar__series--before");
    expect(html).not.toContain("Terminaste el programa.");
  });
});

describe("learner skill profile for the team", () => {
  const completedAt = new Date("2026-03-02T18:00:00Z");

  it("says so when the learner has not taken the diagnostic", () => {
    const html = renderToStaticMarkup(<LearnerSkillProfile profile={{ baseline: null, final: null }} />);
    expect(html).toContain("Todavía no completa el diagnóstico inicial.");
    expect(html).not.toContain("skill-radar");
  });

  it("shows the starting point, then the growth", () => {
    const start = renderToStaticMarkup(
      <LearnerSkillProfile profile={{ baseline: { results: baseline, completedAt }, final: null }} />,
    );
    expect(start).toContain("Diagnóstico inicial: 2 mar 2026");
    expect(start).toContain("Diagnóstico final pendiente");
    expect(start).not.toContain("skill-radar__series--before");

    const end = renderToStaticMarkup(
      <LearnerSkillProfile
        profile={{
          baseline: { results: baseline, completedAt },
          final: { results: final, completedAt: new Date("2026-06-01T18:00:00Z") },
        }}
      />,
    );
    expect(end).toContain("Diagnóstico final: 1 jun 2026");
    expect(end).toContain("skill-radar__series--before");
    expect(end).toContain("+34 desde el inicio");
  });
});
