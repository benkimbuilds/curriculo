import { redirect } from "next/navigation";

import { CommunityTabs } from "@/components/events/community-tabs";
import { GalleryProjectsSection } from "@/components/gallery/gallery-projects-section";
import {
  filterGalleryEntries,
  mapGalleryEntriesToCards,
} from "@/components/gallery/gallery-shared";
import { getCurrentSession } from "@/modules/auth/session";
import { listGalleryForViewer } from "@/modules/community/db-community";

import { GalleryActionToasts } from "./[id]/gallery-action-toasts";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ buscar?: string; orden?: string; estrella?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const [{ enabled, entries }, query] = await Promise.all([
    listGalleryForViewer(session.user.id),
    searchParams,
  ]);
  const projects = mapGalleryEntriesToCards(filterGalleryEntries(entries, query));

  return (
      <div className="app-content app-content--wide">
        <CommunityTabs active="proyectos" />
        <GalleryActionToasts
          listOnly
          ownStarBlocked={query.estrella === "propia"}
          starred={query.estrella === "1"}
        />
        <GalleryProjectsSection
          disabled={{
            title: "La galería todavía no está habilitada",
            body: "El equipo la activará cuando la operación de moderación esté lista. Tus entregas y tu avance continúan disponibles.",
          }}
          empty={{
            title: "Aún no hay proyectos publicados",
            body: "Las entregas no se publican solas. Cuando alguien prepare su presentación en Mis proyectos y la active para Comunidad, aparecerá aquí.",
          }}
          enabled={enabled}
          hero={{
            eyebrow: "Comunidad",
            title: "Proyectos de la comunidad",
            badge: "Comunidad verificada",
            lede: "Descubre lo que otras personas están construyendo y deja un comentario.",
          }}
          projects={projects}
          query={query}
          surface="community"
        />
      </div>
  );
}
