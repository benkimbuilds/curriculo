import type { ComponentType } from "react";

import { Compass, People, Shield } from "./icons";
import {
  SidebarComunidadIcon,
  SidebarInicioIcon,
  SidebarMentoriaIcon,
  SidebarMisProyectosIcon,
  SidebarPerfilIcon,
  SidebarProgramaIcon,
  SidebarResumenIcon,
  SidebarUsuariosIcon,
} from "./sidebar-icons";

export type SidebarLinkIcon =
  | "book"
  | "compass"
  | "folder"
  | "grid"
  | "home"
  | "message"
  | "people"
  | "shield"
  | "summary"
  | "user"
  | "users";

export const sidebarLinkIcons: Record<SidebarLinkIcon, ComponentType<{ className?: string }>> = {
  book: SidebarProgramaIcon,
  compass: Compass,
  folder: SidebarMisProyectosIcon,
  grid: SidebarComunidadIcon,
  home: SidebarInicioIcon,
  message: SidebarMentoriaIcon,
  people: People,
  shield: Shield,
  summary: SidebarResumenIcon,
  user: SidebarPerfilIcon,
  users: SidebarUsuariosIcon,
};
