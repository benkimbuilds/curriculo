import { getSkillLevel } from "@/modules/skills/scoring";
import { getSkill, listSkillsByCategory, skillCategoryLabels } from "@/modules/skills/taxonomy";
import { skillCategories, type SkillComparison, type SkillResults } from "@/modules/skills/types";

const weekList = new Intl.ListFormat("es-MX", { style: "long", type: "conjunction" });

function formatWeeks(weeks: readonly number[]): string {
  return weeks.length === 1 ? `la semana ${weeks[0]}` : `las semanas ${weekList.format(weeks.map(String))}`;
}

/** "+12", "0" or "−3", with a real minus sign. */
export function formatSkillDelta(delta: number): string {
  if (delta === 0) return "0";
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

function scoreIn(results: SkillResults, skillId: string): number {
  return results.skills.find((entry) => entry.skillId === skillId)?.score ?? 0;
}

/** General, technical and soft averages; with `final`, each shows its growth. */
export function SkillSummary({ baseline, final = null }: { baseline: SkillResults; final?: SkillResults | null }) {
  const current = final ?? baseline;
  const tiles = [
    { key: "overall", label: "General", value: current.overall, before: baseline.overall },
    { key: "technical", label: "Técnicas", value: current.technical, before: baseline.technical },
    { key: "soft", label: "Blandas", value: current.soft, before: baseline.soft },
  ];
  return (
    <dl className="skill-summary">
      {tiles.map((tile) => (
        <div className={`skill-summary__tile skill-summary__tile--${tile.key}`} key={tile.key}>
          <dt>{tile.label}</dt>
          <dd>
            <strong>{tile.value}</strong>
            <span>/100</span>
            {final ? (
              <em className={tile.value - tile.before > 0 ? "is-growth" : undefined}>
                {formatSkillDelta(tile.value - tile.before)} desde el inicio
              </em>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The skills that grew the most between both diagnostics, largest first.
 * Renders nothing when no skill grew, so it never headlines a flat result.
 */
export function SkillGrowth({ comparison, limit = 3 }: { comparison: SkillComparison; limit?: number }) {
  const top = comparison.skills
    .filter(({ delta }) => delta > 0)
    .sort((left, right) => right.delta - left.delta)
    .slice(0, limit);
  if (top.length === 0) return null;
  return (
    <section aria-labelledby="skill-growth-title" className="skill-growth">
      <h2 id="skill-growth-title">Donde más creciste</h2>
      <ol>
        {top.map((entry) => (
          <li key={entry.skillId}>
            <em>{formatSkillDelta(entry.delta)}</em>
            <strong>{getSkill(entry.skillId).label}</strong>
            <span>
              De {entry.baseline} a {entry.final}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The radar as text: every skill with its score, level and the weeks that
 * develop it. With `final`, each row shows where the learner started.
 * Pass `category` to show only one group (e.g. inside tabs).
 */
export function SkillBreakdown({
  baseline,
  final = null,
  dense = false,
  category,
}: {
  baseline: SkillResults;
  final?: SkillResults | null;
  /** Drops descriptions and week hints, for narrow columns. */
  dense?: boolean;
  /** When set, renders only that category and omits its group heading. */
  category?: (typeof skillCategories)[number];
}) {
  const categories = category ? [category] : skillCategories;
  return (
    <div className={`skill-breakdown${dense ? " skill-breakdown--dense" : ""}`}>
      {categories.map((group) => (
        <section className={`skill-breakdown__group skill-breakdown__group--${group}`} key={group}>
          {category ? null : <h3>{skillCategoryLabels[group]}</h3>}
          <ul>
            {listSkillsByCategory(group).map((skill) => {
              const before = scoreIn(baseline, skill.id);
              const current = final ? scoreIn(final, skill.id) : before;
              const level = getSkillLevel(current);
              return (
                <li className="skill-row" key={skill.id}>
                  <div className="skill-row__head">
                    <strong>{skill.label}</strong>
                    <span className={`skill-level skill-level--${level.id}`}>{level.label}</span>
                  </div>
                  {dense ? null : <p className="skill-row__description">{skill.description}</p>}
                  <div className="skill-row__meter">
                    <span aria-hidden="true" className="skill-row__track">
                      <span style={{ width: `${current}%` }} />
                      {final ? <i style={{ left: `${before}%` }} /> : null}
                    </span>
                    <span className="skill-row__score">
                      {final ? (
                        <>
                          <span className="sr-only">De </span>
                          {before}
                          <span aria-hidden="true"> → </span>
                          <span className="sr-only"> a </span>
                          {current}
                        </>
                      ) : (
                        current
                      )}
                      <small>/100</small>
                    </span>
                    {final ? (
                      <span className={`skill-row__delta${current - before > 0 ? " is-growth" : ""}`}>
                        {formatSkillDelta(current - before)}
                      </span>
                    ) : null}
                  </div>
                  {dense ? null : <small className="skill-row__weeks">Lo trabajas en {formatWeeks(skill.weeks)}.</small>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
