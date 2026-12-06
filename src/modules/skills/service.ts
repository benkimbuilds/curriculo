import { and, eq, sql } from "drizzle-orm";

import { db, type Database } from "@/db";
import { skillDiagnostics } from "@/db/schema";
import { recordAuditEvent } from "@/modules/audit/service";
import { ApplicationError, ResourceNotFoundError } from "@/shared/errors";

import { resolveOpenPhase, type DiagnosticPhase } from "./phases";
import { programDiagnostic } from "./program-diagnostic";
import { compareSkillResults, parseDiagnosticAnswers, scoreDiagnostic } from "./scoring";
import type { DiagnosticDefinition, SkillComparison, SkillResults } from "./types";

export type SkillDiagnosticRecord = typeof skillDiagnostics.$inferSelect;

export class DiagnosticClosedError extends ApplicationError {
  constructor(reason: "completed" | "outdated" | "baseline-required") {
    super("This diagnostic can no longer be changed.", "DIAGNOSTIC_CLOSED", 409, { reason });
  }
}

export interface SkillProfileSnapshot {
  results: SkillResults;
  completedAt: Date;
}

/** Completed diagnostics of one person, ready for the radar chart. */
export interface SkillProfile {
  baseline: SkillProfileSnapshot | null;
  final: SkillProfileSnapshot | null;
  /** Present once both phases are completed. */
  comparison: SkillComparison | null;
}

function attemptOf(userId: string, phase: DiagnosticPhase, definition: DiagnosticDefinition) {
  return and(
    eq(skillDiagnostics.userId, userId),
    eq(skillDiagnostics.diagnosticId, definition.id),
    eq(skillDiagnostics.phase, phase),
  );
}

export async function findDiagnostic(
  userId: string,
  phase: DiagnosticPhase,
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<SkillDiagnosticRecord | undefined> {
  const [record] = await database.select().from(skillDiagnostics).where(attemptOf(userId, phase, definition)).limit(1);
  return record;
}

export async function hasCompletedDiagnostic(
  userId: string,
  phase: DiagnosticPhase,
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<boolean> {
  const [record] = await database
    .select({ id: skillDiagnostics.id })
    .from(skillDiagnostics)
    .where(and(attemptOf(userId, phase, definition), eq(skillDiagnostics.status, "completed")))
    .limit(1);
  return Boolean(record);
}

/**
 * Opens the attempt for a phase, or returns the one already there so a learner
 * who leaves midway resumes with their answers. An attempt left in progress
 * under an older version of the questions restarts empty.
 */
export async function startDiagnostic(
  input: { userId: string; phase: DiagnosticPhase },
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<SkillDiagnosticRecord> {
  if (input.phase === "final" && !(await hasCompletedDiagnostic(input.userId, "baseline", database, definition))) {
    throw new DiagnosticClosedError("baseline-required");
  }

  await database
    .insert(skillDiagnostics)
    .values({
      userId: input.userId,
      diagnosticId: definition.id,
      diagnosticVersion: definition.version,
      phase: input.phase,
    })
    .onConflictDoNothing({
      target: [skillDiagnostics.userId, skillDiagnostics.diagnosticId, skillDiagnostics.phase],
    });

  const existing = await findDiagnostic(input.userId, input.phase, database, definition);
  if (!existing) throw new Error("Failed to open the skill diagnostic.");
  if (existing.status === "completed" || existing.diagnosticVersion === definition.version) return existing;

  const now = new Date();
  const [restarted] = await database
    .update(skillDiagnostics)
    .set({ diagnosticVersion: definition.version, answers: {}, startedAt: now, updatedAt: now })
    .where(and(eq(skillDiagnostics.id, existing.id), eq(skillDiagnostics.status, "in_progress")))
    .returning();
  return restarted ?? existing;
}

/** Merges validated answers into an attempt that is still in progress. */
export async function saveDiagnosticAnswers(
  input: { userId: string; phase: DiagnosticPhase; answers: unknown },
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<SkillDiagnosticRecord> {
  const answers = parseDiagnosticAnswers(definition, input.answers);
  const [saved] = await database
    .update(skillDiagnostics)
    .set({
      // Single statement, so two tabs saving different questions both land.
      answers: sql`${skillDiagnostics.answers} || ${JSON.stringify(answers)}::jsonb`,
      updatedAt: new Date(),
    })
    .where(
      and(
        attemptOf(input.userId, input.phase, definition),
        eq(skillDiagnostics.status, "in_progress"),
        eq(skillDiagnostics.diagnosticVersion, definition.version),
      ),
    )
    .returning();
  if (saved) return saved;

  const existing = await findDiagnostic(input.userId, input.phase, database, definition);
  if (!existing) throw new ResourceNotFoundError("Skill diagnostic");
  throw new DiagnosticClosedError(existing.status === "completed" ? "completed" : "outdated");
}

/**
 * Scores the attempt and freezes it. Optional `answers` are merged first, so
 * finishing does not depend on every earlier save having reached the server.
 * Completing twice returns the stored result instead of rescoring.
 */
export async function completeDiagnostic(
  input: { userId: string; phase: DiagnosticPhase; answers?: unknown },
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<SkillDiagnosticRecord> {
  const submitted = parseDiagnosticAnswers(definition, input.answers ?? {});
  return database.transaction(async (transaction) => {
    const [attempt] = await transaction
      .select()
      .from(skillDiagnostics)
      .where(attemptOf(input.userId, input.phase, definition))
      .limit(1)
      .for("update");
    if (!attempt) throw new ResourceNotFoundError("Skill diagnostic");
    if (attempt.status === "completed") return attempt;
    if (attempt.diagnosticVersion !== definition.version) throw new DiagnosticClosedError("outdated");

    const answers = { ...parseDiagnosticAnswers(definition, attempt.answers), ...submitted };
    const results = scoreDiagnostic(definition, answers);
    const now = new Date();
    const [completed] = await transaction
      .update(skillDiagnostics)
      .set({ status: "completed", answers, results, completedAt: now, updatedAt: now })
      .where(eq(skillDiagnostics.id, attempt.id))
      .returning();
    if (!completed) throw new Error("Failed to complete the skill diagnostic.");

    await recordAuditEvent(transaction, {
      actorUserId: input.userId,
      eventType: "skills.diagnostic_completed",
      subjectType: "skill_diagnostic",
      subjectId: completed.id,
      metadata: {
        diagnosticId: definition.id,
        diagnosticVersion: definition.version,
        phase: input.phase,
        overall: results.overall,
      },
    });
    return completed;
  });
}

/** The learner's completed diagnostics and the phase they may take now, if any. */
export async function getDiagnosticState(
  input: { userId: string; programCompleted: boolean },
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<{ profile: SkillProfile; openPhase: DiagnosticPhase | null }> {
  const profile = await getSkillProfile(input.userId, database, definition);
  return {
    profile,
    openPhase: resolveOpenPhase({
      baselineCompleted: profile.baseline !== null,
      finalCompleted: profile.final !== null,
      programCompleted: input.programCompleted,
    }),
  };
}

export async function getSkillProfile(
  userId: string,
  database: Database = db,
  definition: DiagnosticDefinition = programDiagnostic,
): Promise<SkillProfile> {
  const records = await database
    .select({
      phase: skillDiagnostics.phase,
      results: skillDiagnostics.results,
      completedAt: skillDiagnostics.completedAt,
    })
    .from(skillDiagnostics)
    .where(
      and(
        eq(skillDiagnostics.userId, userId),
        eq(skillDiagnostics.diagnosticId, definition.id),
        eq(skillDiagnostics.status, "completed"),
      ),
    );

  const snapshot = (phase: DiagnosticPhase): SkillProfileSnapshot | null => {
    const record = records.find((item) => item.phase === phase);
    return record?.results && record.completedAt
      ? { results: record.results, completedAt: record.completedAt }
      : null;
  };
  const baseline = snapshot("baseline");
  const final = snapshot("final");
  return {
    baseline,
    final,
    comparison: baseline && final ? compareSkillResults(baseline.results, final.results) : null,
  };
}
