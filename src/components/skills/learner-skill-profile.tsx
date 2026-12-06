import type { SkillResults } from "@/modules/skills/types";

import { SkillBreakdown, SkillSummary } from "./skill-breakdown";
import { SkillRadar } from "./skill-radar";

interface Snapshot {
  results: SkillResults;
  completedAt: Date;
}

const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" });

/**
 * A learner's skill map as the team sees it. The caller decides who may see
 * it: render this only after the page has authorized the viewer for that
 * learner.
 */
export function LearnerSkillProfile({
  profile,
}: {
  profile: { baseline: Snapshot | null; final: Snapshot | null };
}) {
  const { baseline, final } = profile;
  if (!baseline) {
    return <p className="learner-skill-profile__empty">Todavía no completa el diagnóstico inicial.</p>;
  }
  return (
    <div className="learner-skill-profile">
      <p className="learner-skill-profile__dates">
        Diagnóstico inicial: {dateFormat.format(baseline.completedAt)}
        {final ? ` · Diagnóstico final: ${dateFormat.format(final.completedAt)}` : " · Diagnóstico final pendiente"}
      </p>
      <SkillSummary baseline={baseline.results} final={final?.results} />
      <div className="learner-skill-profile__body">
        <SkillRadar baseline={baseline.results} final={final?.results} />
        <SkillBreakdown baseline={baseline.results} dense final={final?.results} />
      </div>
      <p className="learner-skill-profile__note">
        El diagnóstico combina lo que la persona reporta de su experiencia con preguntas de conocimiento. Sirve para
        orientar el acompañamiento, no para calificar.
      </p>
    </div>
  );
}
