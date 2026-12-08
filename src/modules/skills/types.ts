export const skillCategories = ["technical", "soft"] as const;
export type SkillCategory = (typeof skillCategories)[number];

export const skillIds = [
  "tooling",
  "html-css",
  "javascript",
  "testing",
  "react",
  "fullstack",
  "data",
  "ai",
  "problem-solving",
  "collaboration",
  "communication",
  "product",
] as const;
export type SkillId = (typeof skillIds)[number];

/** One axis of the skill map. Order in `skillIds` is the order around the radar. */
export interface SkillDefinition {
  id: SkillId;
  category: SkillCategory;
  label: string;
  /** Fits on a radar axis; keep it under ~18 characters. */
  shortLabel: string;
  description: string;
  /** Guided weeks whose lessons and project develop this skill. */
  weeks: readonly number[];
}

/**
 * - `experience`: self-report that opens the knowledge checks of a technical skill.
 * - `knowledge`: one correct option plus "Aún no lo sé".
 * - `situational`: every option earns partial credit for how closely it follows
 *   the practice the program teaches.
 * - `habit`: self-reported frequency.
 */
export type DiagnosticQuestionKind = "experience" | "knowledge" | "situational" | "habit";

export interface DiagnosticOption {
  id: string;
  label: string;
  /** Share of the question's weight earned, from 0 to 1. Server-side only. */
  credit: number;
}

export interface DiagnosticQuestion {
  id: string;
  skillId: SkillId;
  kind: DiagnosticQuestionKind;
  prompt: string;
  /** Optional snippet shown under the prompt. */
  code?: string;
  options: readonly DiagnosticOption[];
  /** Relative weight inside its skill. */
  weight: number;
  /** Curriculum lessons that teach what the question checks. */
  lessonIds: readonly string[];
  /**
   * Id of an `experience` question. This question is only asked, and only
   * counts, when the learner reports some experience there.
   */
  requires?: string;
}

export type DiagnosticScope = { kind: "program" } | { kind: "week"; week: number };

export interface DiagnosticDefinition {
  id: string;
  /** Bump on any change to questions, options, credits or weights. */
  version: number;
  scope: DiagnosticScope;
  title: string;
  questions: readonly DiagnosticQuestion[];
}

/** Question id -> chosen option id. */
export type DiagnosticAnswers = Readonly<Record<string, string>>;

/** What the browser receives: no credits, so the answer key stays on the server. */
export interface PublicDiagnosticQuestion {
  id: string;
  skillId: SkillId;
  kind: DiagnosticQuestionKind;
  prompt: string;
  code?: string;
  options: readonly { id: string; label: string }[];
  /** Shown only after one of `optionIds` is chosen on `questionId`. */
  requires?: { questionId: string; optionIds: readonly string[] };
}

export interface SkillScore {
  skillId: SkillId;
  /** 0 to 100. */
  score: number;
}

/** Snapshot stored with a completed diagnostic and plotted on the radar. */
export interface SkillResults {
  skills: readonly SkillScore[];
  technical: number;
  soft: number;
  overall: number;
}

export type SkillLevelId = "starting" | "developing" | "capable" | "strong";

export interface SkillLevel {
  id: SkillLevelId;
  label: string;
  /** Lowest score that reaches this level. */
  from: number;
}

export interface SkillDelta {
  skillId: SkillId;
  baseline: number;
  final: number;
  delta: number;
}

export interface SkillComparison {
  skills: readonly SkillDelta[];
  technical: number;
  soft: number;
  overall: number;
}
