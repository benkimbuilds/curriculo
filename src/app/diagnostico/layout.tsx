import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AccountMenu } from "@/components/auth/account-menu";
import { Logo } from "@/components/logo";
import { AppSessionProvider } from "@/components/session/app-session-provider";
import { getCurrentSession } from "@/modules/auth/session";

// Titles live on each page so they keep the site-wide title template.
export const metadata: Metadata = { robots: { index: false } };

// Onboarding enfocado: sin la navegación de la plataforma, para que la única
// tarea en pantalla sea el diagnóstico. Cada página valida su propio acceso.
export default async function DiagnosticLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion?next=%2Fdiagnostico");
  return (
    <AppSessionProvider value={{ userName: session.user.name, roleLabel: "", showProfile: false }}>
      <div className="diagnostic-shell">
        <a className="skip-link" href="#contenido">Saltar al contenido</a>
        <header className="diagnostic-shell__header">
          <Logo />
          <AccountMenu />
        </header>
        <main className="diagnostic-shell__main" id="contenido">
          {children}
        </main>
      </div>
    </AppSessionProvider>
  );
}
