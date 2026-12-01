import Link from "next/link";
import type { ReactNode } from "react";

import { AuthAside } from "./auth-aside";
import { Logo } from "./logo";

export function AuthShell({ title, body, children, footer }: { title: string; body: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Logo />
        <div className="auth-panel__content">
          <h1>{title}</h1>
          <p>{body}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
        <Link className="auth-back" href="/">← Volver al inicio</Link>
      </section>
      <AuthAside />
    </main>
  );
}
