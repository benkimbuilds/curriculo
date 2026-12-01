import { redirect } from "next/navigation";

import { Check, ExternalLink, GitBranch } from "@/components/icons";
import { CountPill } from "@/components/count-pill";
import { Avatar } from "@/components/ui";
import { getCurrentSession } from "@/modules/auth/session";
import { getOwnProfile } from "@/modules/community/db-profile";

import { ProfileTabs } from "./profile-tabs";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ guardado?: string; tab?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const [profile, query] = await Promise.all([getOwnProfile(session.user.id), searchParams]);
  const visibilityLabel = profile.profileVisible ? "Comunidad verificada" : "Solo tú";
  const initialTab = query.tab === "seguridad" ? "seguridad" : "perfil";

  return (
    <div className="app-content app-content--wide profile-page">
      <header className="profile-hero">
        <Avatar color="green" name={profile.chosenName} size="lg" />
        <div className="profile-hero__copy">
          <div className="profile-hero__title-row">
            <div>
              <h1>{profile.chosenName}</h1>
            </div>
            <div className="profile-hero__pills">
              <CountPill>
                {profile.emailVerified ? <Check /> : null}
                {profile.emailVerified ? "Cuenta activa" : "Verificación pendiente"}
              </CountPill>
              <CountPill>{visibilityLabel}</CountPill>
            </div>
          </div>
          {profile.bio ? <p className="profile-hero__bio">{profile.bio}</p> : null}
          <p className="profile-hero__context">
            <span>{profile.email}</span>
            {profile.githubUsername ? (
              <>
                <span aria-hidden="true">·</span>
                <a href={`https://github.com/${profile.githubUsername}`} rel="noreferrer" target="_blank">
                  <GitBranch /> {profile.githubUsername} <ExternalLink />
                </a>
              </>
            ) : null}
          </p>
        </div>
      </header>

      <section className="profile-editor" aria-label="Editar cuenta">
        <ProfileTabs
          initial={{
            chosenName: profile.chosenName,
            githubUsername: profile.githubUsername,
            linkedinUrl: profile.linkedinUrl,
            xHandle: profile.xHandle,
            instagramHandle: profile.instagramHandle,
            showSocialLinks: profile.showSocialLinks,
            bio: profile.bio,
            profileVisible: profile.profileVisible,
            isMinor: profile.isMinor,
          }}
          initialTab={initialTab}
          justSaved={Boolean(query.guardado)}
        />
      </section>
    </div>
  );
}
