"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ChangePasswordForm } from "./change-password-form";
import { ProfileForm } from "./profile-form";

type ProfileTab = "perfil" | "seguridad";

type ProfileFormValues = {
  chosenName: string;
  githubUsername: string;
  linkedinUrl: string;
  xHandle: string;
  instagramHandle: string;
  showSocialLinks: boolean;
  bio: string;
  profileVisible: boolean;
  isMinor: boolean;
};

export function ProfileTabs({
  initial,
  justSaved = false,
  initialTab = "perfil",
}: {
  initial: ProfileFormValues;
  justSaved?: boolean;
  initialTab?: ProfileTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<ProfileTab>(initialTab);

  function selectTab(next: ProfileTab) {
    setTab(next);
    const href = next === "perfil" ? "/perfil" : "/perfil?tab=seguridad";
    router.replace(href, { scroll: false });
  }

  return (
    <div className="profile-tabs">
      <div className="profile-tabs__list" role="tablist" aria-label="Secciones de perfil">
        <button
          aria-controls="profile-panel-perfil"
          aria-selected={tab === "perfil"}
          className={tab === "perfil" ? "is-active" : undefined}
          id="profile-tab-perfil"
          onClick={() => selectTab("perfil")}
          role="tab"
          type="button"
        >
          Perfil
        </button>
        <button
          aria-controls="profile-panel-seguridad"
          aria-selected={tab === "seguridad"}
          className={tab === "seguridad" ? "is-active" : undefined}
          id="profile-tab-seguridad"
          onClick={() => selectTab("seguridad")}
          role="tab"
          type="button"
        >
          Seguridad
        </button>
      </div>

      <div
        aria-labelledby="profile-tab-perfil"
        className="profile-tabs__panel"
        hidden={tab !== "perfil"}
        id="profile-panel-perfil"
        role="tabpanel"
      >
        <ProfileForm initial={initial} justSaved={justSaved && tab === "perfil"} />
      </div>

      <div
        aria-labelledby="profile-tab-seguridad"
        className="profile-tabs__panel"
        hidden={tab !== "seguridad"}
        id="profile-panel-seguridad"
        role="tabpanel"
      >
        <ChangePasswordForm />
      </div>
    </div>
  );
}
