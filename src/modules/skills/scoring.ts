import { skills } from "./taxonomy";
import type {
  DiagnosticAnswers,
  DiagnosticDefinition,
  DiagnosticQuestion,
  PublicDiagnosticQuestion,
  SkillCategory,
  SkillComparison,
  SkillLevel,
  SkillResults,
  SkillScore,
} from "./types";

export class DiagnosticAnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiagnosticAnswerError";
  }
}

export class DiagnosticIncompleteError extends Error {
  constructor(readonly pendingQuestionIds: readonly string[]) {
    super(`Diagnostic has ${pendingQuestionIds.length} unanswered question(s).`);
    this.name = "DiagnosticIncompleteError";
  }
}

export const skillLevels: readonly SkillLevel[] = [
  { id: "starting", label: "Por descubrir", from: 0 },
  { id: "developing", label: "En desarrollo", from: 25 },
  { id: "capable", label: "Competente", from: 50 },
  { id: "strong", label: "Sólido", from: 75 },
];

export function getSkillLevel(score: number): SkillLevel {
  return skillLevels.findLast((level) => score >= level.from) ?? skillLevels[0];
}

function creditOf(question: DiagnosticQuestion, answers: DiagnosticAnswers): number | undefined {
  // Own-property lookup: answers come from the browser and from stored JSON.
  const optionId = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
  return question.options.find(({ id }) => id === optionId)?.credit;
}

/** A question with `requires` is asked only once that experience answer earns credit. */
function isAsked(
  question: DiagnosticQuestion,
  byId: ReadonlyMap<string, DiagnosticQuestion>,
  answers: DiagnosticAnswers,
): boolean {
  if (!question.requires) return true;
  const gate = byId.get(question.requires);
  return gate !== undefined && (creditOf(gate, answers) ?? 0) > 0;
}

function indexQuestions(definition: DiagnosticDefinition): Map<string, DiagnosticQuestion> {
  return new Map(definition.questions.map((question) => [question.id, question]));
}

/** Questions the learner still has to answer, in definition order. */
export function listPendingQuestionIds(definition: DiagnosticDefinition, answers: DiagnosticAnswers): string[] {
  const byId = indexQuestions(definition);
  return definition.questions
    .filter((question) => isAsked(question, byId, answers) && creditOf(question, answers) === undefined)
    .map(({ id }) => id);
}

/**
 * Accepts untrusted input and returns answers that all point at a real
 * question and one of its options. Anything else is rejected rather than
 * dropped, so a stale or tampered client fails loudly.
 */
export function parseDiagnosticAnswers(definition: DiagnosticDefinition, input: unknown): DiagnosticAnswers {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new DiagnosticAnswerError("Answers must be an object of question id to option id.");
  }
  const byId = indexQuestions(definition);
  const answers: Record<string, string> = {};
  for (const [questionId, optionId] of Object.entries(input)) {
    const question = byId.get(questionId);
    if (!question) throw new DiagnosticAnswerError(`Unknown question "${questionId}".`);
    if (typeof optionId !== "string" || !question.options.some(({ id }) => id === optionId)) {
      throw new DiagnosticAnswerError(`Unknown option for question "${questionId}".`);
    }
    answers[questionId] = optionId;
  }
  return answers;
}

function average(values: readonly number[]): number {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}

/**
 * Turns a finished set of answers into a 0-100 score per skill.
 *
 * A skill's score is the weighted credit of its questions. Knowledge checks
 * that were skipped because the learner reported no experience still count in
 * the denominator, so "never used it" scores 0 instead of being left out.
 */
export function scoreDiagnostic(definition: DiagnosticDefinition, answers: DiagnosticAnswers): SkillResults {
  const pending = listPendingQuestionIds(definition, answers);
  if (pending.length > 0) throw new DiagnosticIncompleteError(pending);

  const byId = indexQuestions(definition);
  const skillScores: SkillScore[] = skills.map((skill) => {
    const questions = definition.questions.filter(({ skillId }) => skillId === skill.id);
    const totalWeight = questions.reduce((sum, { weight }) => sum + weight, 0);
    const earned = questions.reduce(
      (sum, question) =>
        sum + (isAsked(question, byId, answers) ? question.weight * (creditOf(question, answers) ?? 0) : 0),
      0,
    );
    return { skillId: skill.id, score: totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0 };
  });

  const categoryAverage = (category: SkillCategory) =>
    average(
      skills.flatMap((skill, index) => (skill.category === category ? [skillScores[index].score] : [])),
    );

  return {
    skills: skillScores,
    technical: categoryAverage("technical"),
    soft: categoryAverage("soft"),
    overall: average(skillScores.map(({ score }) => score)),
  };
}

/** Growth between the diagnostic taken at the start and the one taken at the end. */
export function compareSkillResults(baseline: SkillResults, final: SkillResults): SkillComparison {
  const scoreIn = (results: SkillResults, skillId: string) =>
    results.skills.find((entry) => entry.skillId === skillId)?.score ?? 0;
  return {
    skills: skills.map(({ id }) => {
      const before = scoreIn(baseline, id);
      const after = scoreIn(final, id);
      return { skillId: id, baseline: before, final: after, delta: after - before };
    }),
    technical: final.technical - baseline.technical,
    soft: final.soft - baseline.soft,
    overall: final.overall - baseline.overall,
  };
}

/** Strips credits so the answer key never reaches the browser. */
export function toPublicDiagnostic(definition: DiagnosticDefinition): PublicDiagnosticQuestion[] {
  const byId = indexQuestions(definition);
  return definition.questions.map((question) => {
    const gate = question.requires ? byId.get(question.requires) : undefined;
    return {
      id: question.id,
      skillId: question.skillId,
      kind: question.kind,
      prompt: question.prompt,
      ...(question.code ? { code: question.code } : {}),
      options: question.options.map(({ id, label }) => ({ id, label })),
      ...(gate
        ? {
            requires: {
              questionId: gate.id,
              optionIds: gate.options.filter(({ credit }) => credit > 0).map(({ id }) => id),
            },
          }
        : {}),
    };
  });
}
