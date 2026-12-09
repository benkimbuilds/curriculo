import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { loadStudentContext } from "@/app/(app)/programa/student-data";
import { ArrowRight } from "@/components/icons";
import { SkillSummary } from "@/components/skills/skill-breakdown";
import { SkillRadar } from "@/components/skills/skill-radar";
import { SkillResultTabs } from "@/components/skills/skill-result-tabs";
import { getDiagnosticState } from "@/modules/skills/service";

export const metadata: Metadata = { title: "Tu mapa de habilidades" };

const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Mexico_City" });

export default async function DiagnosticResultPage() {
  const context = await loadStudentContext("/diagnostico/resultado", { skipDiagnosticGate: true });
  const { profile, openPhase } = await getDiagnosticState({
    userId: context.user.id,
    programCompleted: context.enrollment.status === "completed",
  });
  const { baseline, final, comparison } = profile;
  if (!baseline) redirect("/diagnostico");

  return (
    <article className="diagnostic-result">
      <header className="diagnostic-result__header">
        <p className="eyebrow">Diagnóstico de habilidades</p>
        <h1>{final ? "Así creciste en el programa" : "Tu punto de partida"}</h1>
        <p className="lede">
          {final
            ? `La línea punteada es tu diagnóstico inicial (${dateFormat.format(baseline.completedAt)}); el área morada, el final (${dateFormat.format(final.completedAt)}).`
            : "Este mapa es tu punto de partida en cada habilidad del programa. No hay un resultado bueno o malo: es la referencia contra la que vas a medir tu avance al terminar."}
        </p>
      </header>

      <SkillSummary baseline={baseline.results} final={final?.results} />

      <div className="diagnostic-result__body">
        <section aria-label="Habilidad por habilidad" className="diagnostic-result__detail">
          <SkillResultTabs baseline={baseline.results} comparison={comparison} final={final?.results} />
        </section>

        <section aria-label="Mapa de habilidades" className="diagnostic-result__map">
          <SkillRadar baseline={baseline.results} final={final?.results} />
        </section>
      </div>

      <footer className="diagnostic-result__actions">
        {openPhase === "final" ? (
          <Link className="button button--primary" href="/diagnostico">
            Hacer el diagnóstico final <ArrowRight />
          </Link>
        ) : null}
        <Link className={`button ${openPhase === "final" ? "button--ghost" : "button--primary"}`} href="/dashboard">
          Ir a mi inicio <ArrowRight />
        </Link>
        {final ? null : (
          <p>Diagnóstico inicial del {dateFormat.format(baseline.completedAt)}. Lo repetirás al terminar el programa.</p>
        )}
      </footer>
    </article>
  );
}
