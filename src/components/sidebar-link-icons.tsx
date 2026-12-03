import type { ComponentType } from "react";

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
  | "compass"
  | "docs"
  | "folder"
  | "grid"
  | "home"
  | "message"
  | "partner"
  | "people"
  | "shield"
  | "summary"
  | "user"
  | "users";

export const sidebarLinkIcons: Record<SidebarLinkIcon, ComponentType<{ className?: string }>> = {
  book: SidebarProgramaIcon,
  compass: Compass,
  docs: SidebarDocsIcon,
  folder: SidebarMisProyectosIcon,
  grid: SidebarComunidadIcon,
  home: SidebarInicioIcon,
  message: SidebarMentoriaIcon,
  partner: SidebarPartnersIcon,
  people: People,
  shield: Shield,
  summary: SidebarResumenIcon,
  user: SidebarPerfilIcon,
  users: SidebarUsuariosIcon,
};
