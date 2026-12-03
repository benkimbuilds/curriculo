"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import { PARTNER_ARCHITECTURE_SUMMARY } from "./partner-architecture";

export function PartnerDocsArchitectureModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) dialog.close();
    };

    dialog.addEventListener("click", onClick);
    return () => dialog.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <button
        className="button button--ghost"
        onClick={() => dialogRef.current?.showModal()}
        type="button"
      >
        Arquitectura
      </button>

      <dialog
        aria-labelledby="partner-architecture-title"
        className="quick-user-modal partner-docs-architecture-modal"
        ref={dialogRef}
      >
        <div className="quick-user-modal__panel">
          <header className="quick-user-modal__header">
            <div className="quick-user-modal__title">
              <h2 id="partner-architecture-title">Arquitectura</h2>
            </div>
            <button
              aria-label="Cerrar"
              className="quick-user-modal__close"
              onClick={() => dialogRef.current?.close()}
              type="button"
            >
              <X size={18} />
            </button>
          </header>

          <div className="partner-docs-architecture-modal__body">
            <figure className="partner-docs-architecture-modal__figure">
              <img
                alt="Diagrama de secuencia del flujo partner: Learner, Launcher, IquitiAPI, GrantDB y PartnerIframe"
                className="partner-docs-architecture-modal__image"
                height={760}
                src="/images/partner-architecture.svg?v=2"
                width={1100}
              />
            </figure>

            <div className="partner-docs-architecture-modal__summary">
              <p className="partner-docs-architecture-modal__summary-label">Flujo</p>
              <ol className="partner-docs-architecture-modal__steps">
                {PARTNER_ARCHITECTURE_SUMMARY.map((item, index) => (
                  <li key={item}>
                    <span aria-hidden="true" className="partner-docs-architecture-modal__step-n">
                      {index + 1}
                    </span>
                    <p>{item}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
