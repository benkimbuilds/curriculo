"use client";

import { useState } from "react";

import type { SkillComparison, SkillResults } from "@/modules/skills/types";

import { SkillBreakdown, SkillGrowth } from "./skill-breakdown";

type ResultTab = "technical" | "soft" | "growth";

/**
 * Compact detail panel for the diagnostic result: one skill category at a
 * time, plus growth when both diagnostics exist.
 */
export function SkillResultTabs({
  baseline,
  final = null,
  comparison = null,
}: {
  baseline: SkillResults;
  final?: SkillResults | null;
  comparison?: SkillComparison | null;
}) {
  const [tab, setTab] = useState<ResultTab>("technical");
  const showGrowth = Boolean(comparison?.skills.some(({ delta }) => delta > 0));

  return (
    <div className="skill-result-tabs">
      <div className="skill-result-tabs__list" role="tablist" aria-label="Detalle por habilidad">
        <button
          aria-controls="skill-result-panel-technical"
          aria-selected={tab === "technical"}
          className={tab === "technical" ? "is-active" : undefined}
          id="skill-result-tab-technical"
          onClick={() => setTab("technical")}
          role="tab"
          type="button"
        >
          Técnicas
        </button>
        <button
          aria-controls="skill-result-panel-soft"
          aria-selected={tab === "soft"}
          className={tab === "soft" ? "is-active" : undefined}
          id="skill-result-tab-soft"
          onClick={() => setTab("soft")}
          role="tab"
          type="button"
        >
          Blandas
        </button>
        {showGrowth ? (
          <button
            aria-controls="skill-result-panel-growth"
            aria-selected={tab === "growth"}
            className={tab === "growth" ? "is-active" : undefined}
            id="skill-result-tab-growth"
            onClick={() => setTab("growth")}
            role="tab"
            type="button"
          >
            Crecimiento
          </button>
        ) : null}
      </div>

      <div
        aria-labelledby="skill-result-tab-technical"
        className="skill-result-tabs__panel"
        hidden={tab !== "technical"}
        id="skill-result-panel-technical"
        role="tabpanel"
      >
        <SkillBreakdown baseline={baseline} category="technical" dense final={final} />
      </div>

      <div
        aria-labelledby="skill-result-tab-soft"
        className="skill-result-tabs__panel"
        hidden={tab !== "soft"}
        id="skill-result-panel-soft"
        role="tabpanel"
      >
        <SkillBreakdown baseline={baseline} category="soft" dense final={final} />
      </div>

      {showGrowth && comparison ? (
        <div
          aria-labelledby="skill-result-tab-growth"
          className="skill-result-tabs__panel"
          hidden={tab !== "growth"}
          id="skill-result-panel-growth"
          role="tabpanel"
        >
          <SkillGrowth comparison={comparison} />
        </div>
      ) : null}
    </div>
  );
}
