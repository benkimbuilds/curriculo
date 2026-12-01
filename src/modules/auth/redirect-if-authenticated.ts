import "server-only";

import { redirect } from "next/navigation";

import { resolvePublicAccountCta } from "@/modules/authorization/account-link";
import { getCurrentSession } from "@/modules/auth/session";

/** Si ya hay sesión, saca al usuario de login/registro hacia su destino. */
export async function redirectIfAuthenticated(next?: string | null) {
  const session = await getCurrentSession();
  if (!session) return;

  if (next?.startsWith("/") && !next.startsWith("//")) {
    redirect(next);
  }

  const { accountHref } = await resolvePublicAccountCta();
  redirect(accountHref === "/iniciar-sesion" || accountHref === "/registro" ? "/dashboard" : accountHref);
}
