import type { DiagnosticDefinition, DiagnosticOption, DiagnosticQuestion, SkillId } from "./types";

/**
 * Program-wide diagnostic: what a learner already brings across the 12 weeks.
 *
 * Each technical skill opens with a self-report of experience. Learners who
 * have never used the skill skip its two knowledge checks, so someone starting
 * from zero answers 16 questions instead of 32 and is not asked to guess at
 * vocabulary they have not met yet. Soft skills pair one situational judgment
 * with one self-reported habit.
 *
 * Stored answers reference question and option ids. Option ids of knowledge
 * and situational questions are positional (a, b, c, d): any edit to prompts,
 * options, credits or weights must bump `version` so in-progress attempts
 * restart and completed attempts keep the score they were given.
 */

const EXPERIENCE_WEIGHT = 3;
const FUNDAMENTALS_WEIGHT = 3;
const APPLIED_WEIGHT = 4;
const SITUATIONAL_WEIGHT = 6;
const HABIT_WEIGHT = 4;

export const UNSURE_OPTION_ID = "unsure";

const experienceScale: readonly DiagnosticOption[] = [
  { id: "never", label: "Nunca lo he usado", credit: 0 },
  { id: "tried", label: "Lo he probado un poco", credit: 1 / 3 },
  { id: "guided", label: "Lo he usado siguiendo guías o tutoriales", credit: 2 / 3 },
  { id: "fluent", label: "Lo uso por mi cuenta con soltura", credit: 1 },
];

const frequencyScale: readonly DiagnosticOption[] = [
  { id: "never", label: "Nunca", credit: 0 },
  { id: "rarely", label: "Rara vez", credit: 1 / 3 },
  { id: "sometimes", label: "A veces", credit: 2 / 3 },
  { id: "usually", label: "Casi siempre", credit: 1 },
];

const optionLetters = ["a", "b", "c", "d"] as const;

function experience(skillId: SkillId, prompt: string): DiagnosticQuestion {
  return {
    id: `${skillId}.experience`,
    skillId,
    kind: "experience",
    prompt,
    options: experienceScale,
    weight: EXPERIENCE_WEIGHT,
    lessonIds: [],
  };
}

type KnowledgeInput = {
  prompt: string;
  code?: string;
  /** Exactly four options; `correct` marks the single right one. */
  options: readonly [KnowledgeOption, KnowledgeOption, KnowledgeOption, KnowledgeOption];
  lessonIds: readonly string[];
};
type KnowledgeOption = { label: string; correct?: true };

function knowledge(
  skillId: SkillId,
  level: "fundamentals" | "applied",
  input: KnowledgeInput,
): DiagnosticQuestion {
  return {
    id: `${skillId}.${level}`,
    skillId,
    kind: "knowledge",
    prompt: input.prompt,
    code: input.code,
    options: [
      ...input.options.map((option, index) => ({
        id: optionLetters[index],
        label: option.label,
        credit: option.correct ? 1 : 0,
      })),
      { id: UNSURE_OPTION_ID, label: "Aún no lo sé", credit: 0 },
    ],
    weight: level === "fundamentals" ? FUNDAMENTALS_WEIGHT : APPLIED_WEIGHT,
    lessonIds: input.lessonIds,
    requires: `${skillId}.experience`,
  };
}

type SituationalOption = { label: string; credit: number };

function situational(
  skillId: SkillId,
  input: {
    prompt: string;
    options: readonly [SituationalOption, SituationalOption, SituationalOption, SituationalOption];
    lessonIds: readonly string[];
  },
): DiagnosticQuestion {
  return {
    id: `${skillId}.situation`,
    skillId,
    kind: "situational",
    prompt: input.prompt,
    options: input.options.map((option, index) => ({ id: optionLetters[index], ...option })),
    weight: SITUATIONAL_WEIGHT,
    lessonIds: input.lessonIds,
  };
}

function habit(
  skillId: SkillId,
  prompt: string,
  scale: readonly DiagnosticOption[] = frequencyScale,
): DiagnosticQuestion {
  return {
    id: `${skillId}.habit`,
    skillId,
    kind: "habit",
    prompt,
    options: scale,
    weight: HABIT_WEIGHT,
    lessonIds: [],
  };
}

const questions: readonly DiagnosticQuestion[] = [
  // Terminal, Git y GitHub — semanas 1 y 5
  experience("tooling", "¿Qué tanto has usado la terminal y Git para trabajar en un proyecto?"),
  knowledge("tooling", "fundamentals", {
    prompt: "En Git, ¿qué hace el comando `git add index.html`?",
    options: [
      { label: "Sube el archivo a GitHub." },
      { label: "Prepara esa versión del archivo para incluirla en el siguiente commit.", correct: true },
      { label: "Crea un archivo nuevo llamado index.html." },
      { label: "Guarda en el disco los cambios que hiciste en el editor." },
    ],
    lessonIds: ["week-01-lesson-03"],
  }),
  knowledge("tooling", "applied", {
    prompt:
      "Vas a corregir un error en un repositorio que compartes con tu equipo. ¿Qué flujo permite que revisen tu cambio antes de integrarlo?",
    options: [
      { label: "Crear una rama corta, hacer commits enfocados y abrir un pull request.", correct: true },
      { label: "Hacer el cambio directamente en main y avisar cuando ya esté publicado." },
      { label: "Acumular todos los cambios de la semana en un solo commit sobre main." },
      { label: "Copiar el repositorio a otra carpeta y compartir esa copia." },
    ],
    lessonIds: ["week-05-lesson-03"],
  }),

  // HTML, CSS y accesibilidad — semanas 1 y 2
  experience("html-css", "¿Qué tanto has construido páginas con HTML y CSS?"),
  knowledge("html-css", "fundamentals", {
    prompt: "¿Por qué conviene usar `<nav>`, `<main>` y `<footer>` en lugar de solo `<div>`?",
    options: [
      { label: "Porque el navegador los carga más rápido que un `<div>`." },
      { label: "Porque traen estilos que no se pueden lograr con CSS." },
      {
        label: "Porque describen el significado del contenido para navegadores y tecnologías de asistencia.",
        correct: true,
      },
      { label: "Porque los `<div>` dejaron de funcionar en navegadores modernos." },
    ],
    lessonIds: ["week-01-lesson-04"],
  }),
  knowledge("html-css", "applied", {
    prompt:
      "Quieres que tres tarjetas se vean en fila en pantallas anchas y en columna en un teléfono. ¿Qué enfoque es el más adecuado?",
    options: [
      { label: "Dar a cada tarjeta un ancho fijo, por ejemplo `width: 400px`." },
      { label: "Crear dos páginas: una para teléfono y otra para escritorio." },
      { label: "Ubicar cada tarjeta con `position: absolute` y coordenadas." },
      { label: "Usar Flexbox o Grid y cambiar la distribución con una media query.", correct: true },
    ],
    lessonIds: ["week-02-lesson-02", "week-02-lesson-03"],
  }),

  // JavaScript y lógica de programación — semanas 3 y 4
  experience("javascript", "¿Qué tanto has programado con JavaScript?"),
  knowledge("javascript", "fundamentals", {
    prompt: "¿Qué imprime este código en la consola?",
    code: [
      "let total = 0;",
      "for (const precio of [10, 20, 30]) {",
      "  if (precio > 15) {",
      "    total += precio;",
      "  }",
      "}",
      "console.log(total);",
    ].join("\n"),
    options: [{ label: "60" }, { label: "50", correct: true }, { label: "30" }, { label: "0" }],
    lessonIds: ["week-03-lesson-01"],
  }),
  knowledge("javascript", "applied", {
    prompt:
      "Dentro de una función `async`, ¿cuál es la forma correcta de obtener los datos JSON de una API con `fetch`?",
    options: [
      { label: "`const datos = fetch(url).json();`" },
      { label: "`const datos = JSON.parse(fetch(url));`" },
      {
        label: "`const respuesta = await fetch(url); const datos = await respuesta.json();`",
        correct: true,
      },
      { label: "`const datos = await fetch(url).body;`" },
    ],
    lessonIds: ["week-04-lesson-03"],
  }),

  // Pruebas y depuración — semanas 3, 5, 6 y 12
  experience("testing", "¿Qué tanto has depurado errores o escrito pruebas automatizadas?"),
  knowledge("testing", "fundamentals", {
    prompt: "En las herramientas de desarrollo del navegador, ¿para qué sirve un breakpoint?",
    options: [
      { label: "Pausa la ejecución en una línea para inspeccionar los valores en ese momento.", correct: true },
      { label: "Marca una línea para que el navegador la omita." },
      { label: "Guarda una copia de respaldo del archivo." },
      { label: "Mide cuánto tarda en cargar la página." },
    ],
    lessonIds: ["week-03-lesson-04"],
  }),
  knowledge("testing", "applied", {
    prompt: "¿Qué describe mejor una buena prueba unitaria?",
    options: [
      { label: "Revisa los detalles internos del código para fallar ante cualquier cambio." },
      { label: "Aprovecha el resultado de la prueba anterior para no repetir preparación." },
      { label: "Existe sobre todo para subir el porcentaje de cobertura." },
      {
        label: "Comprueba un comportamiento desde su contrato público y da el mismo resultado en cada ejecución.",
        correct: true,
      },
    ],
    lessonIds: ["week-05-lesson-02"],
  }),

  // React y TypeScript — semana 6
  experience("react", "¿Qué tanto has usado React o TypeScript?"),
  knowledge("react", "fundamentals", {
    prompt: "¿Qué ventaja principal aporta TypeScript sobre JavaScript?",
    options: [
      { label: "Hace que el código corra más rápido en el navegador." },
      { label: "Señala errores de tipos mientras escribes, antes de ejecutar el código.", correct: true },
      { label: "Sustituye a HTML y CSS dentro de los componentes." },
      { label: "Permite ejecutar el código sin navegador ni Node.js." },
    ],
    lessonIds: ["week-06-lesson-01"],
  }),
  knowledge("react", "applied", {
    prompt:
      "En un componente de React guardas un arreglo en el estado `tareas`. ¿Cuál es la forma correcta de agregar una tarea?",
    options: [
      { label: "`tareas.push(nueva); setTareas(tareas);`" },
      { label: "`tareas = [...tareas, nueva];`" },
      { label: "`setTareas([...tareas, nueva]);`", correct: true },
      { label: "`setTareas(tareas.push(nueva));`" },
    ],
    lessonIds: ["week-06-lesson-03"],
  }),

  // Next.js y aplicaciones full stack — semana 7
  experience("fullstack", "¿Qué tanto has construido aplicaciones con Next.js u otro framework full stack?"),
  knowledge("fullstack", "fundamentals", {
    prompt: "En el App Router de Next.js, ¿qué archivo define la página de la ruta `/cursos`?",
    options: [
      { label: "`app/cursos/page.tsx`", correct: true },
      { label: "`app/cursos.html`" },
      { label: "`app/cursos/index.tsx`" },
      { label: "`app/routes/cursos.ts`" },
    ],
    lessonIds: ["week-07-lesson-01"],
  }),
  knowledge("fullstack", "applied", {
    prompt: "¿Cuándo necesita un componente de Next.js la directiva `\"use client\"`?",
    options: [
      { label: "Siempre que lea información de la base de datos." },
      { label: "En todos los componentes, para que se muestren en el navegador." },
      { label: "Solo cuando el componente tiene estilos propios." },
      { label: "Cuando usa estado, eventos o APIs del navegador.", correct: true },
    ],
    lessonIds: ["week-07-lesson-02"],
  }),

  // Datos, seguridad y despliegue — semanas 8 y 12
  experience("data", "¿Qué tanto has trabajado con bases de datos, inicio de sesión o despliegues?"),
  knowledge("data", "fundamentals", {
    prompt: "¿Qué consulta SQL obtiene solo las tareas del usuario con id 7?",
    options: [
      { label: "`GET tareas IF usuario_id = 7;`" },
      { label: "`SELECT usuario_id = 7 FROM tareas;`" },
      { label: "`SELECT * FROM tareas WHERE usuario_id = 7;`", correct: true },
      { label: "`FIND tareas BY usuario_id 7;`" },
    ],
    lessonIds: ["week-08-lesson-02"],
  }),
  knowledge("data", "applied", {
    prompt: "¿Cuál es la diferencia entre autenticación y autorización?",
    options: [
      { label: "Son dos nombres para el mismo paso de iniciar sesión." },
      {
        label: "La autenticación comprueba quién eres; la autorización decide qué puedes hacer.",
        correct: true,
      },
      { label: "La autenticación protege la contraseña; la autorización protege la base de datos." },
      { label: "La autenticación ocurre en el navegador y la autorización en el servidor." },
    ],
    lessonIds: ["week-08-lesson-03"],
  }),

  // IA aplicada — semanas 9 y 10
  experience(
    "ai",
    "¿Qué tanto has integrado un modelo de IA en un programa o aplicación, más allá de conversar con un chat?",
  ),
  knowledge("ai", "fundamentals", {
    prompt:
      "Tu aplicación le pide a un modelo de IA una lista de tareas en formato JSON. ¿Qué debes hacer con la respuesta antes de guardarla?",
    options: [
      { label: "Guardarla tal cual: el modelo respeta el formato que le pediste." },
      { label: "Preguntarle al modelo si su respuesta es correcta." },
      { label: "Convertirla a texto plano para evitar errores." },
      { label: "Validar que cumple el esquema esperado y rechazarla si no.", correct: true },
    ],
    lessonIds: ["week-09-lesson-02"],
  }),
  knowledge("ai", "applied", {
    prompt:
      "Un asistente debe responder solo con las notas aprobadas del curso y recibe una pregunta que ninguna nota cubre. ¿Qué comportamiento es el correcto?",
    options: [
      { label: "Indicar que no tiene evidencia suficiente y no inventar una respuesta.", correct: true },
      { label: "Responder con el conocimiento general del modelo." },
      { label: "Citar la nota más parecida aunque no responda la pregunta." },
      { label: "Dar la respuesta más probable y marcarla como verificada." },
    ],
    lessonIds: ["week-10-lesson-01", "week-10-lesson-03"],
  }),

  // Resolución de problemas — semana 3
  situational("problem-solving", {
    prompt: "Llevas 40 minutos con un error que no entiendes. ¿Qué haces?",
    options: [
      { label: "Busco el mensaje en internet y pruebo soluciones hasta que alguna funcione.", credit: 0.5 },
      {
        label:
          "Leo el mensaje, pruebo una hipótesis a la vez y, si sigo sin avanzar, pido ayuda contando qué intenté.",
        credit: 1,
      },
      { label: "Le pido a alguien que lo resuelva y me comparta la solución.", credit: 0.25 },
      { label: "Dejo esa parte para después y sigo con otra cosa.", credit: 0 },
    ],
    lessonIds: ["week-03-lesson-04"],
  }),
  habit(
    "problem-solving",
    "Cuando enfrentas un problema grande, ¿con qué frecuencia lo divides en pasos pequeños antes de empezar?",
  ),

  // Colaboración en equipo — semana 5
  situational("collaboration", {
    prompt: "Revisas el trabajo de alguien de tu equipo y encuentras algo que parece un error. ¿Qué haces?",
    options: [
      { label: "Lo corrijo yo sin avisarle, para ahorrar tiempo.", credit: 0.25 },
      { label: "No digo nada para evitar un conflicto.", credit: 0 },
      {
        label: "Le explico qué observé, por qué podría ser un problema y le propongo una alternativa.",
        credit: 1,
      },
      { label: "Le digo que está mal y que lo vuelva a hacer.", credit: 0.5 },
    ],
    lessonIds: ["week-05-lesson-04"],
  }),
  habit(
    "collaboration",
    "¿Has trabajado en equipo sobre un mismo proyecto, repartiendo tareas y acordando cómo integrarlas?",
    [
      { id: "never", label: "Nunca", credit: 0 },
      { id: "rarely", label: "Una o dos veces", credit: 1 / 3 },
      { id: "sometimes", label: "Varias veces", credit: 2 / 3 },
      { id: "usually", label: "Es mi forma habitual de trabajar", credit: 1 },
    ],
  ),

  // Comunicación y documentación — semana 12
  situational("communication", {
    prompt: "Tienes tres minutos para presentar tu proyecto a alguien que no lo conoce. ¿Cómo lo organizas?",
    options: [
      {
        label: "Explico el problema y para quién es, muestro el recorrido principal y cierro con una decisión importante.",
        credit: 1,
      },
      { label: "Muestro todas las pantallas, una por una, hasta que se acabe el tiempo.", credit: 0.5 },
      { label: "Leo partes del código para demostrar que funciona.", credit: 0.25 },
      { label: "Improviso según lo que se me ocurra en el momento.", credit: 0 },
    ],
    lessonIds: ["week-12-lesson-03", "week-12-lesson-04"],
  }),
  habit(
    "communication",
    "¿Con qué frecuencia dejas por escrito tu trabajo (notas, instrucciones o un README) para que otra persona lo entienda sin preguntarte?",
  ),

  // Pensamiento de producto — semanas 9 y 11
  situational("product", {
    prompt: "Quieres crear una aplicación que ayude a tu comunidad. ¿Qué haces primero?",
    options: [
      { label: "Elijo la tecnología que más quiero aprender y busco dónde aplicarla.", credit: 0.25 },
      { label: "Empiezo a programar y decido sobre la marcha.", credit: 0 },
      { label: "Anoto todas las funciones que podría tener y empiezo por la más interesante.", credit: 0.5 },
      {
        label: "Hablo con quienes la usarían, observo el problema y defino una versión pequeña que pueda probar pronto.",
        credit: 1,
      },
    ],
    lessonIds: ["week-11-lesson-01", "week-11-lesson-02"],
  }),
  habit(
    "product",
    "Cuando tienes un proyecto con fecha de entrega, ¿con qué frecuencia defines qué entra y qué queda fuera antes de empezar?",
  ),
];

export const programDiagnostic: DiagnosticDefinition = {
  id: "program-diagnostic",
  version: 1,
  scope: { kind: "program" },
  title: "Diagnóstico de habilidades",
  questions,
};
