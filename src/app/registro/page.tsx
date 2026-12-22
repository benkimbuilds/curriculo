import Link from "next/link";

import { AuthShell } from "@/components/auth-shell";
import { RegisterForm } from "@/components/auth-forms";
import { redirectIfAuthenticated } from "@/modules/auth/redirect-if-authenticated";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  await redirectIfAuthenticated(next);

  const signInHref = next ? `/iniciar-sesion?next=${encodeURIComponent(next)}` : "/iniciar-sesion";

  return (
    <AuthShell
      body="Crea tu cuenta y empieza hoy a construir la primera versión de tu idea."
      footer={
        <>
          ¿Ya tienes cuenta? <Link href={signInHref}>Inicia sesión</Link>
        </>
      }
      title="Regístrate"
    >
      <RegisterForm returnTo={next ?? "/dashboard"} />
    </AuthShell>
  );
}
