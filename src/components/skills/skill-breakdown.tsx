import { getSkillLevel } from "@/modules/skills/scoring";
import { listSkillsByCategory, skillCategoryLabels } from "@/modules/skills/taxonomy";
import { skillCategories, type SkillResults } from "@/modules/skills/types";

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
 * The radar as text: every skill with its score, level and the weeks that
 * develop it. With `final`, each row shows where the learner started.
 */
export function SkillBreakdown({
  baseline,
  final = null,
  dense = false,
}: {
  baseline: SkillResults;
  final?: SkillResults | null;
  /** Drops descriptions and week hints, for narrow columns. */
  dense?: boolean;
}) {
  return (
    <div className={`skill-breakdown${dense ? " skill-breakdown--dense" : ""}`}>
      {skillCategories.map((category) => (
        <section className={`skill-breakdown__group skill-breakdown__group--${category}`} key={category}>
          <h3>{skillCategoryLabels[category]}</h3>
          <ul>
            {listSkillsByCategory(category).map((skill) => {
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
