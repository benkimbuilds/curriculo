export type PartnerCurriculumSnapshot = {
  programName: string;
  weekNumber: number;
  weekTitle: string;
  moduleTitle?: string;
  lessonTitle?: string;
  lessonSlug?: string;
};

const PROGRAM_NAME = "Fundamentos web · Iquiti";

/** Índice liviano (sin bodies) para defaults de partners en client y server. */
const WEEK_SNAPSHOTS: readonly Omit<PartnerCurriculumSnapshot, "programName">[] = [
  {
    weekNumber: 1,
    weekTitle: "Semana 1 · Empieza como desarrollador o desarrolladora",
    moduleTitle: "Tu equipo y la web · Fundamentos de terminal",
    lessonTitle: "Tu equipo y la web",
    lessonSlug: "week-01-lesson-01",
  },
  {
    weekNumber: 2,
    weekTitle: "Semana 2 · Diseña páginas responsivas e incluyentes",
    moduleTitle: "Fundamentos de CSS · Sistemas de layout",
    lessonTitle: "Fundamentos de CSS",
    lessonSlug: "week-02-lesson-01",
  },
  {
    weekNumber: 3,
    weekTitle: "Semana 3 · Programa con JavaScript",
    moduleTitle: "Valores y flujo de control · Funciones y alcance",
    lessonTitle: "Valores y flujo de control",
    lessonSlug: "week-03-lesson-01",
  },
  {
    weekNumber: 4,
    weekTitle: "Semana 4 · Crea experiencias web interactivas",
    moduleTitle: "DOM y eventos · Formularios y almacenamiento",
    lessonTitle: "DOM y eventos",
    lessonSlug: "week-04-lesson-01",
  },
  {
    weekNumber: 5,
    weekTitle: "Semana 5 · Colabora con JavaScript mantenible",
    moduleTitle: "Módulos y dependencias · Pruebas de comportamiento",
    lessonTitle: "Módulos y dependencias",
    lessonSlug: "week-05-lesson-01",
  },
  {
    weekNumber: 6,
    weekTitle: "Semana 6 · Avanza a TypeScript y React",
    moduleTitle: "TypeScript como documentación ejecutable · Componentes y JSX",
    lessonTitle: "TypeScript como documentación ejecutable",
    lessonSlug: "week-06-lesson-01",
  },
  {
    weekNumber: 7,
    weekTitle: "Semana 7 · Construye con Next.js App Router",
    moduleTitle: "Rutas, layouts y navegación · Límites de servidor y cliente",
    lessonTitle: "Rutas, layouts y navegación",
    lessonSlug: "week-07-lesson-01",
  },
  {
    weekNumber: 8,
    weekTitle: "Semana 8 · Persiste y protege datos de la aplicación",
    moduleTitle: "Modelado relacional · Consultas y migraciones",
    lessonTitle: "Modelado relacional",
    lessonSlug: "week-08-lesson-01",
  },
  {
    weekNumber: 9,
    weekTitle: "Semana 9 · Agrega una función de IA acotada",
    moduleTitle: "Definición de producto con IA · Prompts y salida estructurada",
    lessonTitle: "Definición de producto con IA",
    lessonSlug: "week-09-lesson-01",
  },
  {
    weekNumber: 10,
    weekTitle: "Semana 10 · Sustenta y evalúa un asistente de IA",
    moduleTitle: "Recuperación con procedencia · Herramientas y límites de confianza",
    lessonTitle: "Recuperación con procedencia",
    lessonSlug: "week-10-lesson-01",
  },
  {
    weekNumber: 11,
    weekTitle: "Semana 11 · Descubre y construye el alfa de tu proyecto final",
    moduleTitle: "Descubrimiento del problema · Alcance y éxito",
    lessonTitle: "Descubrimiento del problema",
    lessonSlug: "week-11-lesson-01",
  },
  {
    weekNumber: 12,
    weekTitle: "Semana 12 · Fortalece, lanza y presenta tu proyecto final",
    moduleTitle: "Pase de calidad y seguridad · Preparación para producción",
    lessonTitle: "Pase de calidad y seguridad",
    lessonSlug: "week-12-lesson-01",
  },
];

export function resolveCurriculumSnapshot(weekNumber: number): PartnerCurriculumSnapshot | null {
  if (!Number.isFinite(weekNumber) || weekNumber < 1) return null;
  const row = WEEK_SNAPSHOTS.find((item) => item.weekNumber === weekNumber);
  if (!row) {
    return {
      programName: PROGRAM_NAME,
      weekNumber,
      weekTitle: `Semana ${weekNumber}`,
      lessonSlug: `week-${String(weekNumber).padStart(2, "0")}-lesson-01`,
    };
  }
  return {
    programName: PROGRAM_NAME,
    ...row,
  };
}
