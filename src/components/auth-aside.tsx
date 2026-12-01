"use client";

import { useEffect, useState } from "react";

import { ThreadField } from "@/components/brand/thread-field";

/** Promo panel for auth pages. Thread animation only mounts on desktop. */
export function AuthAside() {
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 821px)");
    const sync = () => setAnimate(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <aside className="auth-aside" aria-label="Información del programa">
      <div className="auth-aside__field" data-surface="light">
        <span id="auth-node" className="auth-aside__node" />
        {animate ? (
          <ThreadField
            anchorId="auth-node"
            axis="vertical"
            pointer={false}
            spread={0.95}
            spacing={3.5}
            lines={44}
            className="absolute inset-0 size-full"
          />
        ) : null}
      </div>
      <div className="auth-aside__copy">
        <p className="editorial-label">Academia Iquiti</p>
        <h2>Tu idea, lista para abrirse.</h2>
        <p>Doce semanas de práctica, desde cero, hasta publicar un proyecto propio.</p>
        <dl>
          <div>
            <dt>Construyes</dt>
            <dd>La primera versión</dd>
          </div>
          <div>
            <dt>Conectas</dt>
            <dd>Con tu comunidad</dd>
          </div>
          <div>
            <dt>Cuentas</dt>
            <dd>
              Con mentoría
              <br />
              de emprendedores
            </dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
