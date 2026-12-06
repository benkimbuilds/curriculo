import { skills } from "@/modules/skills/taxonomy";
import type { SkillResults } from "@/modules/skills/types";

import {
  RADAR_HEIGHT,
  RADAR_WIDTH,
  radarLabelPlacement,
  radarPoint,
  radarRing,
  radarSector,
  toPolygonPoints,
} from "./radar-geometry";

const RINGS = [0.25, 0.5, 0.75, 1];
const axisCount = skills.length;
const firstSoftIndex = skills.findIndex(({ category }) => category === "soft");

function scoresOf(results: SkillResults): number[] {
  return skills.map(({ id }) => results.skills.find((entry) => entry.skillId === id)?.score ?? 0);
}

function Series({ scores, tone }: { scores: readonly number[]; tone: "current" | "before" }) {
  const points = scores.map((score, index) => radarPoint(index, axisCount, score));
  return (
    <g className={`skill-radar__series skill-radar__series--${tone}`}>
      <polygon points={toPolygonPoints(points)} />
      {points.map((point, index) => (
        <circle cx={point.x} cy={point.y} key={skills[index].id} r={tone === "current" ? 3.2 : 2.4} />
      ))}
    </g>
  );
}

/**
 * Radar of the twelve skills. With only `baseline` it shows the starting
 * point; with `final` it draws the starting point as a dashed outline under
 * the current profile, so growth reads as the area between both shapes.
 *
 * Rendered on the server as plain SVG: it needs no client JavaScript and is
 * already in place on first paint. Axis labels are HTML laid over the SVG so
 * their text keeps a readable size when the chart shrinks on a phone.
 */
export function SkillRadar({
  baseline,
  final = null,
  className = "",
}: {
  baseline: SkillResults;
  final?: SkillResults | null;
  className?: string;
}) {
  const baselineScores = scoresOf(baseline);
  const finalScores = final ? scoresOf(final) : null;
  const summary = skills
    .map((skill, index) =>
      finalScores
        ? `${skill.label}: de ${baselineScores[index]} a ${finalScores[index]}`
        : `${skill.label}: ${baselineScores[index]}`,
    )
    .join("; ");

  return (
    <figure className={`skill-radar ${className}`.trim()}>
      <div className="skill-radar__chart">
        <svg
          aria-label={`Mapa de habilidades en escala de 0 a 100. ${summary}.`}
          role="img"
          viewBox={`0 0 ${RADAR_WIDTH} ${RADAR_HEIGHT}`}
        >
          <polygon className="skill-radar__soft-sector" points={radarSector(firstSoftIndex, axisCount - 1, axisCount)} />
          {RINGS.map((share) => (
            <polygon className="skill-radar__ring" key={share} points={radarRing(axisCount, share)} />
          ))}
          {skills.map((skill, index) => {
            const edge = radarPoint(index, axisCount, 100);
            return (
              <line
                className="skill-radar__spoke"
                key={skill.id}
                x1={RADAR_WIDTH / 2}
                x2={edge.x}
                y1={RADAR_HEIGHT / 2}
                y2={edge.y}
              />
            );
          })}
          {finalScores ? <Series scores={baselineScores} tone="before" /> : null}
          <Series scores={finalScores ?? baselineScores} tone="current" />
        </svg>
        {skills.map((skill, index) => {
          const placement = radarLabelPlacement(index, axisCount);
          return (
            <span
              aria-hidden="true"
              className={`skill-radar__label skill-radar__label--${skill.category} skill-radar__label--${placement.horizontal} skill-radar__label--${placement.vertical}`}
              key={skill.id}
              style={{ left: `${placement.left}%`, top: `${placement.top}%`, maxWidth: `${placement.maxWidth}%` }}
            >
              {skill.shortLabel}
            </span>
          );
        })}
      </div>
      <figcaption className="skill-radar__legend">
        {finalScores ? (
          <>
            <span className="skill-radar__key skill-radar__key--before">Al inicio</span>
            <span className="skill-radar__key skill-radar__key--current">Al terminar</span>
          </>
        ) : null}
        <span className="skill-radar__key skill-radar__key--technical">Técnicas</span>
        <span className="skill-radar__key skill-radar__key--soft">Blandas</span>
        <span className="skill-radar__scale">Cada anillo son 25 puntos</span>
      </figcaption>
    </figure>
  );
}
