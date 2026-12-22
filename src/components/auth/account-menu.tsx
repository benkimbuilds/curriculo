"use client";

import { LogOut, QrCode, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAppSession } from "@/components/session/app-session-provider";
import { authClient } from "@/modules/auth/client";

function initialsFrom(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function AccountMenu() {
  const { userName, roleLabel, showProfile } = useAppSession();
  const router = useRouter();
  const pathname = usePathname();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const [pending, setPending] = useState(false);
  const label = userName.trim() || "Mi cuenta";
  const initials = initialsFrom(label);

  useEffect(() => {
    if (detailsRef.current?.open) {
      detailsRef.current.open = false;
    }
  }, [pathname]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const details = detailsRef.current;
      if (!details?.open) return;
      if (event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      const details = detailsRef.current;
      if (event.key === "Escape" && details?.open) {
        details.open = false;
        summaryRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function signOut() {
    setPending(true);
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
    await authClient.signOut();
    router.push("/iniciar-sesion");
    router.refresh();
  }

  return (
    <details className="account-menu" ref={detailsRef}>
      <summary aria-label="Abrir menú de cuenta" className="account-menu__trigger" ref={summaryRef}>
        <span className="avatar avatar--green avatar--sm" aria-hidden="true">
          {initials}
        </span>
        <span className="account-menu__meta">
          <strong>{label}</strong>
          {roleLabel ? <small>{roleLabel}</small> : null}
        </span>
      </summary>
      <div>
        <Link
          href="/asistencia"
          onClick={() => {
            if (detailsRef.current) detailsRef.current.open = false;
          }}
        >
          Checar asistencia (QR)
        </Link>
        {showProfile ? (
          <Link
            href="/perfil"
            onClick={() => {
              if (detailsRef.current) detailsRef.current.open = false;
            }}
          >
            Mi perfil
          </Link>
        ) : null}
        <button disabled={pending} onClick={signOut} type="button">
          {pending ? "Saliendo…" : "Cerrar sesión"}
        </button>
      </div>
    </details>
  );
}

export function SidebarAccountFooter() {
  const { userName, roleLabel, showProfile } = useAppSession();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const label = userName.trim() || "Mi cuenta";
  const initials = initialsFrom(label);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.push("/iniciar-sesion");
    router.refresh();
  }

  return (
    <div className="sidebar__account">
      <span className="sidebar__account-avatar" aria-hidden="true" title={label}>
        {initials}
      </span>
      <div className="sidebar__account-meta">
        <strong title={label}>{label}</strong>
        {roleLabel ? <small>{roleLabel}</small> : null}
      </div>
      <div className="sidebar__account-actions">
        <Link
          aria-label="Checar asistencia"
          className="sidebar__account-btn"
          href="/asistencia"
          title="Checar asistencia"
        >
          <QrCode size={17} strokeWidth={1.75} />
        </Link>
        {showProfile ? (
          <Link
            aria-label="Mi perfil"
            className="sidebar__account-btn"
            href="/perfil"
            title="Mi perfil"
          >
            <Settings size={17} strokeWidth={1.75} />
          </Link>
        ) : null}
        <button
          aria-label="Cerrar sesión"
          className="sidebar__account-btn"
          disabled={pending}
          onClick={signOut}
          title={pending ? "Saliendo…" : "Cerrar sesión"}
          type="button"
        >
          <LogOut size={17} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
