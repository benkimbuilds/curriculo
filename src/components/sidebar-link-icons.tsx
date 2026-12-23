import type { ComponentType } from "react";
import { CalendarDays, QrCode } from "lucide-react";

import { Compass, People, Shield } from "./icons";
import {
  SidebarComunidadIcon,
  SidebarDocsIcon,
  SidebarInicioIcon,
  SidebarMentoriaIcon,
  SidebarMisProyectosIcon,
  SidebarPartnersIcon,
  SidebarPerfilIcon,
  SidebarProgramaIcon,
  SidebarResumenIcon,
  SidebarUsuariosIcon,
} from "./sidebar-icons";

export type SidebarLinkIcon =
  | "book"
  | "calendar"
  | "compass"
  | "docs"
  | "folder"
  | "grid"
  | "home"
  | "message"
  | "partner"
  | "people"
  | "qr"
  | "shield"
  | "summary"
  | "user"
  | "users";

export const sidebarLinkIcons: Record<SidebarLinkIcon, ComponentType<{ className?: string }>> = {
  book: SidebarProgramaIcon,
  calendar: CalendarDays,
  compass: Compass,
  docs: SidebarDocsIcon,
  folder: SidebarMisProyectosIcon,
  grid: SidebarComunidadIcon,
  home: SidebarInicioIcon,
  message: SidebarMentoriaIcon,
  partner: SidebarPartnersIcon,
  people: People,
  qr: QrCode,
  shield: Shield,
  summary: SidebarResumenIcon,
  user: SidebarPerfilIcon,
  users: SidebarUsuariosIcon,
};
