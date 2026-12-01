import type { Metadata } from "next";
import { CurriculumOverview } from "@/components/curriculum-overview";
import { SiteShell } from "@/components/layout/site-shell";
import { platformCta } from "@/components/layout/platform-cta";
import { listCurriculumWeeks } from "@/modules/curriculum";
import { resolvePublicAccountCta } from "@/modules/authorization/account-link";

export const metadata: Metadata = {
  title: "Programa abierto",
  description:
    "Ruta gratuita de doce semanas para aprender desarrollo web desde cero, con práctica diaria, proyectos verificables y acompañamiento en cohorte.",
};

export default async function CurriculoPage() {
  const weeks = listCurriculumWeeks({ locale: "es-MX" });
  const account = await resolvePublicAccountCta();
  const platformHref = platformCta.external ? platformCta.href : account.accountHref;
  const platformLabel = platformCta.external ? platformCta.shortLabel : account.accountLabel;

  return (
    <SiteShell page="curriculo" platformHref={platformHref} platformLabel={platformLabel}>
      <main id="contenido" tabIndex={-1} className="outline-none pt-header">
        <CurriculumOverview weeks={weeks} accountHref={platformHref} />
      </main>
    </SiteShell>
  );
}
