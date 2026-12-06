import Link from "next/link";

import { ArrowRight } from "@/components/icons";
import type { SkillResults } from "@/modules/skills/types";

import { formatSkillDelta } from "./skill-breakdown";
import { SkillRadar } from "./skill-radar";

/**
 * The learner's skill map on their dashboard: the starting point during the
 * program, an invitation to the final diagnostic once the program is
 * completed, and the growth between both afterwards.
 */
export function SkillMapCard({
  baseline,
  final = null,
  finalOpen = false,
}: {
  baseline: SkillResults;
  final?: SkillResults | null;
  /** The program is completed and the final diagnostic is still pending. */
  finalOpen?: boolean;
}) {
  return (
    <section aria-labelledby="skill-map-card-title" className="skill-map-card">
      <h2 id="skill-map-card-title">Mi mapa de habilidades</h2>
      {finalOpen ? (
        <div className="skill-map-card__final">
          <p>
            <strong>Terminaste el programa.</strong> Repite el diagnóstico y compara tu mapa de hoy con el de tu primer
            día.
          </p>
          <Link className="button button--primary button--small" href="/diagnostico">
            Hacer el diagnóstico final
          </Link>
        </div>
      ) : null}
      <SkillRadar baseline={baseline} final={final} />
      <p className="skill-map-card__note">
        {final ? (
          <>
            General <strong>{final.overall}</strong>/100 · {formatSkillDelta(final.overall - baseline.overall)} desde tu
            diagnóstico inicial.
          </>
        ) : finalOpen ? (
          <>
            General <strong>{baseline.overall}</strong>/100 en tu diagnóstico inicial.
          </>
        ) : (
          <>
            General <strong>{baseline.overall}</strong>/100 · es tu punto de partida. Al terminar el programa verás
            cuánto creciste.
          </>
        )}
      </p>
      <Link className="text-link" href="/diagnostico/resultado">
        Ver habilidad por habilidad <ArrowRight />
      </Link>
    </section>
  );
}
