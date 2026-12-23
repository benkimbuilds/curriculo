import { redirect } from "next/navigation";

import { BackLink } from "@/components/back-link";
import { listOrganizationBranches } from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { getEventKind, toZonedDateKey } from "@/modules/events/catalog";

import { ProposalForm } from "./proposal-form";

export default async function NewEventProposalPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const [query, organizationId] = await Promise.all([searchParams, resolveDefaultOrganizationId()]);
  const branches = await listOrganizationBranches(organizationId);
  const initialKind = getEventKind(query.tipo)?.kind ?? "puntada";

  return (
    <div className="app-content events-page">
      <BackLink href="/galeria/encuentros">Encuentros</BackLink>
      <header className="events-page__header">
        <p className="eyebrow">Comunidad · Activa Iquiti</p>
        <h1>Arma tu encuentro</h1>
        <p className="lede">
          Propón un evento para la comunidad. Toma unos minutos y el equipo de Iquiti te acompaña en el resto.
        </p>
      </header>
      {session.user.emailVerified ? (
        <ProposalForm
          branches={branches.map((branch) => ({ slug: branch.slug, name: branch.name }))}
          initialKind={initialKind}
          todayKey={toZonedDateKey(new Date())}
        />
      ) : (
        <section className="panel">
          <h2>Verifica tu correo primero</h2>
          <p>Para proponer un evento necesitas una cuenta con correo verificado.</p>
        </section>
      )}
    </div>
  );
}
