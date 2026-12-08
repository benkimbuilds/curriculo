import { skillIds, type SkillCategory, type SkillDefinition, type SkillId } from "./types";

/**
 * The skill map of the 12-week program: eight technical skills and four soft
 * skills. Every guided week develops at least one of them, so the same axes
 * serve the program diagnostic and future per-week diagnostics.
 */
const definitions: Record<SkillId, Omit<SkillDefinition, "id">> = {
  tooling: {
    category: "technical",
    label: "Terminal, Git y GitHub",
    shortLabel: "Terminal y Git",
    description: "Moverte por tus archivos con la terminal, registrar cambios con Git y publicar en GitHub.",
    weeks: [1, 5],
  },
  "html-css": {
    category: "technical",
    label: "HTML, CSS y accesibilidad",
    shortLabel: "HTML y CSS",
    description: "Estructurar páginas con HTML semántico y darles un estilo responsivo que cualquiera pueda usar.",
    weeks: [1, 2],
  },
  javascript: {
    category: "technical",
    label: "JavaScript y lógica de programación",
    shortLabel: "JavaScript",
    description: "Resolver problemas con variables, funciones, colecciones, el DOM y código asíncrono.",
    weeks: [3, 4],
  },
  testing: {
    category: "technical",
    label: "Pruebas y depuración",
    shortLabel: "Pruebas",
    description: "Encontrar la causa de un error y comprobar con pruebas que el código hace lo que debe.",
    weeks: [3, 5, 6, 12],
  },
  react: {
    category: "technical",
    label: "React y TypeScript",
    shortLabel: "React y TS",
    description: "Construir interfaces con componentes, estado y tipos que vuelven visibles tus supuestos.",
    weeks: [6],
  },
  fullstack: {
    category: "technical",
    label: "Next.js y aplicaciones full stack",
    shortLabel: "Next.js",
    description: "Conectar rutas, servidor y formularios en una aplicación web completa.",
    weeks: [7],
  },
  data: {
    category: "technical",
    label: "Datos, seguridad y despliegue",
    shortLabel: "Datos y despliegue",
    description: "Guardar información en PostgreSQL, proteger cuentas y publicar una aplicación.",
    weeks: [8, 12],
  },
  ai: {
    category: "technical",
    label: "IA aplicada",
    shortLabel: "IA aplicada",
    description: "Integrar modelos de IA de forma acotada, verificable y responsable.",
    weeks: [9, 10],
  },
  "problem-solving": {
    category: "soft",
    label: "Resolución de problemas",
    shortLabel: "Resolver problemas",
    description: "Dividir un reto en pasos, investigar por tu cuenta y pedir ayuda con evidencia.",
    weeks: [3],
  },
  collaboration: {
    category: "soft",
    label: "Colaboración en equipo",
    shortLabel: "Colaboración",
    description: "Trabajar con otras personas mediante acuerdos claros, ramas y revisiones.",
    weeks: [5],
  },
  communication: {
    category: "soft",
    label: "Comunicación y documentación",
    shortLabel: "Comunicación",
    description: "Explicar tus decisiones por escrito y en una demo para que otras personas las entiendan.",
    weeks: [12],
  },
  product: {
    category: "soft",
    label: "Pensamiento de producto",
    shortLabel: "Producto",
    description: "Entender una necesidad real, acotar el alcance y decidir qué construir primero.",
    weeks: [9, 11],
  },
};

export const skills: readonly SkillDefinition[] = skillIds.map((id) => ({ id, ...definitions[id] }));

export const skillCategoryLabels: Record<SkillCategory, string> = {
  technical: "Habilidades técnicas",
  soft: "Habilidades blandas",
};

export function getSkill(id: SkillId): SkillDefinition {
  return { id, ...definitions[id] };
}

export function isSkillId(value: string): value is SkillId {
  return (skillIds as readonly string[]).includes(value);
}

export function listSkillsByCategory(category: SkillCategory): SkillDefinition[] {
  return skills.filter((skill) => skill.category === category);
}
