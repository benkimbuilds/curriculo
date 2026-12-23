import { QrCode } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "./auth/account-menu";
import { PartnerLauncher } from "./partners/partner-launcher";
import { AppSessionProvider } from "./session/app-session-provider";
import { AppSidebar, type SidebarLink } from "./app-sidebar";
import { Logo } from "./logo";
import { MobileNavMenu } from "./mobile-nav-menu";
import { ProgramNavigation } from "./program-navigation";
import { sidebarLinkIcons } from "./sidebar-link-icons";
import { listCurriculumWeeks } from "@/modules/curriculum";
import { getCurrentSession } from "@/modules/auth/session";
import { hasLearningEnrollment, listCompletedWeekNumbers } from "@/modules/enrollment/queries";
import { loadAuthorizationContext } from "@/modules/authorization/service";
import {
  canLaunchPartners,
  hasPermission,
  type Permission,
  type PlatformRole,
} from "@/modules/authorization/policy";
import { hasLearningAccess } from "@/modules/authorization/navigation";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { arePartnersEnabled, listLaunchablePartners } from "@/modules/partners";

type ShellRole = "student" | "staff" | "admin" | "editor" | "partner";

const studentLinks: SidebarLink[] = [
  { href: "/dashboard", label: "Inicio", icon: "home" },
  { href: "/programa", label: "Mi programa", icon: "book" },
  { href: "/mis-proyectos", label: "Mis proyectos", icon: "folder" },
  { href: "/galeria/encuentros", label: "Comunidad", icon: "grid" },
  { href: "/asistencia", label: "Asistencia", icon: "qr" },
  { href: "/perfil", label: "Mi perfil", icon: "user" },
];

const staffLinks: SidebarLink[] = [
  { href: "/staff", label: "Resumen", icon: "summary" },
  { href: "/staff/mentoria", label: "Mentoría", icon: "message" },
  { href: "/admin/asistencia", label: "Asistencia", icon: "qr" },
  { href: "/admin/encuentros", label: "Encuentros", icon: "calendar" },
  { href: "/staff/moderacion", label: "Moderación", icon: "shield" },
];

const adminLinks: SidebarLink[] = [
  { href: "/admin", label: "Resumen", icon: "summary" },
  { href: "/admin/usuarios", label: "Usuarios", icon: "users" },
  { href: "/admin/asistencia", label: "Asistencia", icon: "qr" },
  { href: "/admin/encuentros", label: "Encuentros", icon: "calendar" },
  { href: "/admin/partners", label: "Partners", icon: "partner" },
  { href: "/staff", label: "Cohortes", icon: "people" },
  { href: "/staff/mentoria", label: "Mentoría", icon: "message" },
  { href: "/staff/moderacion", label: "Moderación", icon: "shield" },
  { href: "/admin/curriculo", label: "Currículo", icon: "compass" },
];

const editorLinks: SidebarLink[] = [{ href: "/admin/curriculo", label: "Currículo", icon: "compass" }];
const partnerLinks: SidebarLink[] = [
  { href: "/partner", label: "Integraciones", icon: "partner" },
  { href: "/partner/docs", label: "Documentación", icon: "docs" },
  { href: "/perfil", label: "Mi perfil", icon: "user" },
];
const learningLinks: SidebarLink[] = [
  { href: "/dashboard", label: "Mi inicio", icon: "home" },
  { href: "/programa", label: "Mi programa", icon: "book" },
  { href: "/mis-proyectos", label: "Mis proyectos", icon: "folder" },
  { href: "/galeria/encuentros", label: "Comunidad", icon: "grid" },
  { href: "/perfil", label: "Mi perfil", icon: "user" },
];

const navigationPermissions: Partial<Record<SidebarLink["href"], Permission>> = {
  "/admin": "role:manage",
  "/admin/asistencia": "attendance:manage",
  "/admin/encuentros": "event:manage",
  "/admin/curriculo": "curriculum:audit",
  "/admin/usuarios": "role:manage",
  "/admin/partners": "partner:review",
  "/partner": "partner:configure",
  "/partner/docs": "partner:configure",
  "/staff": "roster:read",
  "/staff/mentoria": "mentoring:manage",
  "/staff/moderacion": "moderation:manage",
};

export function resolveShellRole(roles: readonly PlatformRole[]): ShellRole {
  if (roles.includes("developer_administrator") || roles.includes("administrator")) return "admin";
  if (roles.includes("instructor") || roles.includes("staff")) return "staff";
  if (roles.includes("curriculum_editor")) return "editor";
  if (roles.includes("student")) return "student";
  if (roles.includes("partner_developer")) return "partner";
  return "student";
}

export async function AppShell({ children, userName }: { children: ReactNode; userName?: string }) {
  const currentSession = await getCurrentSession();
  const organizationId = currentSession ? await resolveDefaultOrganizationId() : null;
  const [authorization, enrolled, completedWeekNumbers, partnersOn] = currentSession && organizationId
    ? await Promise.all([
        loadAuthorizationContext(currentSession.user.id, organizationId),
        hasLearningEnrollment(currentSession.user.id),
        listCompletedWeekNumbers(currentSession.user.id),
        arePartnersEnabled(),
      ])
    : [null, false, [] as number[], false];
  const roles = authorization?.organizationRoles ?? [];
  const role = resolveShellRole(roles);
  const canViewLearning = currentSession ? hasLearningAccess(roles, enrolled) : false;
  const teamLinks = role === "student"
    ? studentLinks
    : role === "editor"
      ? editorLinks
      : role === "admin"
        ? adminLinks
        : role === "partner"
          ? partnerLinks
          : staffLinks;
  const capabilityLinks = role === "staff" && Boolean(authorization && hasPermission(authorization, "curriculum:audit")) ? editorLinks : [];
  // Consola solo para partner_developer (o shells no-admin con configure).
  // Admin ya tiene "Revisión partners"; evita dos navs con el mismo propósito.
  const configureLinks =
    role !== "partner" &&
    role !== "admin" &&
    Boolean(authorization && hasPermission(authorization, "partner:configure"))
      ? [
          { href: "/partner", label: "Integraciones", icon: "partner" as const },
          { href: "/partner/docs", label: "Documentación", icon: "docs" as const },
        ]
      : [];
  const candidateLinks =
    role === "partner"
      ? teamLinks
      : role === "student"
        ? [...teamLinks, ...configureLinks]
        : [...teamLinks, ...capabilityLinks, ...configureLinks, ...(canViewLearning ? learningLinks : [])];
  const links = candidateLinks.filter(({ href }) => {
    const permission = navigationPermissions[href];
    return !permission || Boolean(authorization && hasPermission(authorization, permission));
  });
  const completedWeeks = canViewLearning ? new Set(completedWeekNumbers) : new Set<number>();
  const weeks = canViewLearning ? listCurriculumWeeks().map(({ week, title }) => ({ week, title, completed: completedWeeks.has(week) })) : [];
  const roleLabel =
    role === "student"
      ? "Estudiante"
      : role === "staff"
        ? roles.includes("instructor")
          ? "Mentor"
          : "Staff"
        : role === "editor"
          ? "Edición curricular"
          : role === "partner"
            ? "Partner"
            : "Administración";
  const displayName = userName ?? currentSession?.user.name ?? (role === "student" ? "Mi cuenta" : "Equipo");
  const showProfile = canViewLearning || role === "partner";
  const canLaunch = Boolean(partnersOn && organizationId && authorization && canLaunchPartners(roles));
  const [launchPartners, profileMinor] = canLaunch && currentSession
    ? await Promise.all([
        listLaunchablePartners(organizationId!, roles),
        db
          .select({ isMinor: profiles.isMinor })
          .from(profiles)
          .where(eq(profiles.userId, currentSession.user.id))
          .limit(1)
          .then((rows) => rows[0]?.isMinor === true),
      ])
    : [[], true];

  return (
    <AppSessionProvider value={{ userName: displayName, roleLabel, showProfile }}>
      <div className="app-frame">
        <a className="skip-link" href="#contenido">Saltar al contenido</a>
        <AppSidebar links={links} roleLabel={roleLabel} weeks={weeks} />
        <header className="mobile-app-header">
          <Logo />
          <div className="mobile-app-header__actions">
            <Link
              aria-label="Checar asistencia"
              className="mobile-app-header__qr"
              href="/asistencia"
              title="Checar asistencia"
            >
              <QrCode size={18} strokeWidth={1.9} />
            </Link>
            <AccountMenu />
            <MobileNavMenu>
              {links.map(({ href, label, icon }) => {
                const Icon = sidebarLinkIcons[icon];
                return href === "/programa" ? (
                  <ProgramNavigation key={href} label={label} weeks={weeks} />
                ) : (
                  <Link href={href} key={href}>
                    <Icon />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </MobileNavMenu>
          </div>
        </header>
        <main className="app-main" id="contenido">
          {children}
        </main>
        {launchPartners.length > 0 ? (
          <PartnerLauncher isMinor={profileMinor} partners={launchPartners} />
        ) : null}
      </div>
    </AppSessionProvider>
  );
}
