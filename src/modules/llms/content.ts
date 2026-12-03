import { site } from "@/config/site";
import { listCurriculumWeeks } from "@/modules/curriculum";

function baseUrl(): string {
  return site.url.replace(/\/$/, "");
}

function plainTextResponse(body: string): Response {
  return new Response(`${body.trimEnd()}\n`, {
    headers: {
      "cache-control": "public, max-age=300",
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

export function buildGeneralLlmsTxt(): string {
  const base = baseUrl();
  const lines = [
    `# ${site.name}`,
    "",
    `> ${site.description}`,
    "",
    site.tagline,
    "",
    "## Qué es esto",
    "",
    "Este archivo resume el contexto general de Iquiti para asistentes y agentes.",
    "No incluye el detalle semanal del currículo: ese vive en un documento aparte.",
    "",
    "## Producto",
    "",
    `- Nombre: ${site.name} (${site.shortName})`,
    `- Enfoque: formación aplicada en desarrollo web, creación de soluciones y comunidad`,
    `- Idioma principal: español (México)`,
    `- Sitio: ${base}`,
    "",
    "## Sede",
    "",
    `- Lugar: ${site.location.venue}`,
    `- Dirección: ${site.location.street}, ${site.location.neighborhood}, ${site.location.locality}, ${site.location.region}`,
    `- Mapa: ${site.location.mapsUrl}`,
    "",
    "## Rutas útiles",
    "",
    `- Inicio: ${base}/`,
    `- Currículo (humano): ${base}/curriculo`,
    `- Programa del estudiante: ${base}/programa`,
    `- Partners: ${base}/partner`,
    "",
    "## Documentos para LLMs",
    "",
    `- Contexto general: ${base}/llms.txt`,
    `- Contexto completo del currículo: ${base}/curriculo/llms.txt`,
    "",
    "## Notas para partners e integraciones",
    "",
    "- El contexto de estudiante en partners se entrega por consentimiento + grant JWT + postMessage.",
    "- El curriculum context del grant cubre programa/semana/módulo/clase actuales del learner.",
    `- Para una referencia global del currículo, usa ${base}/curriculo/llms.txt.`,
  ];

  if (site.contact.email) {
    lines.push("", "## Contacto", "", `- Email: ${site.contact.email}`);
  }

  return lines.join("\n");
}

export function buildCurriculumLlmsTxt(): string {
  const base = baseUrl();
  const weeks = listCurriculumWeeks({ locale: "es-MX" });
  const programId = weeks[0]?.programId ?? "web-foundations-mx";
  const contentVersion = weeks[0]?.contentVersion ?? "unknown";

  const lines: string[] = [
    `# ${site.shortName} · Currículo para LLMs`,
    "",
    `> Referencia global del programa publicado (${programId}, versión ${contentVersion}).`,
    "",
    "Usa este archivo cuando necesites el mapa completo del currículo.",
    "El grant de partners solo expone la clase/semana actual del estudiante, no todo el programa.",
    "",
    "## Metadatos",
    "",
    `- Programa: ${programId}`,
    `- Versión de contenido: ${contentVersion}`,
    `- Locale: es-MX`,
    `- Semanas publicadas: ${weeks.length}`,
    `- Documento general: ${base}/llms.txt`,
    `- Vista humana: ${base}/curriculo`,
    `- Ruta del estudiante: ${base}/programa`,
    "",
    "## Semanas",
    "",
  ];

  for (const week of weeks) {
    lines.push(`### Semana ${week.week} · ${week.title}`);
    lines.push("");
    lines.push(`- ID: ${week.id}`);
    lines.push(`- Resumen: ${week.summary}`);
    lines.push(`- Minutos estimados: ${week.estimatedMinutes}`);
    if (week.objectives.length > 0) {
      lines.push("- Objetivos:");
      for (const objective of week.objectives) {
        lines.push(`  - ${objective}`);
      }
    }
    lines.push(`- Proyecto: ${week.project.title} (${week.project.id})`);
    lines.push(`  - ${week.project.summary}`);
    lines.push("");

    for (const module of week.modules) {
      lines.push(`#### Módulo · ${module.title}`);
      lines.push("");
      lines.push(`- ID: ${module.id}`);
      for (const lesson of module.lessons) {
        lines.push(
          `- [${lesson.kind}${lesson.required ? ", required" : ""}] ${lesson.title} (${lesson.id})`,
        );
        lines.push(`  - ${lesson.summary}`);
      }
      lines.push("");
    }
  }

  lines.push("## Cómo enlazar desde un partner");
  lines.push("");
  lines.push("- profile: locale + inscripción (baseline); displayName/email con scope `personal`");
  lines.push("- curriculum.weekNumber / weekTitle → semana actual");
  lines.push("- curriculum.moduleTitle / lessonTitle / lessonSlug → clase actual");
  lines.push(`- Referencia completa: ${base}/curriculo/llms.txt`);

  return lines.join("\n");
}

export function llmsTextResponse(body: string): Response {
  return plainTextResponse(body);
}
