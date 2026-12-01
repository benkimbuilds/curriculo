import { site } from "@/config/site";

/**
 * Destino por defecto del CTA de la Academia (visitantes sin sesión).
 * Con `ACADEMY_PLATFORM_URL` sale a esa plataforma; si no, a iniciar sesión.
 * Si hay sesión, las páginas deben preferir `resolvePublicAccountCta()` (dashboard / equipo).
 * `shortLabel` es la acción del header y del menú móvil; `label` describe el destino en el footer.
 */
export const platformCta = site.academy.platformUrl
  ? {
      href: site.academy.platformUrl,
      label: "Acceder a la Academia",
      shortLabel: "Aplicar",
      external: true,
    }
  : { href: "/iniciar-sesion", label: "Acceder a Curriculo", shortLabel: "Entrar", external: false };
