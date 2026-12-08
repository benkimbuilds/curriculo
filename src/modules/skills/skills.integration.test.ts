import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { auditEvents, skillDiagnostics, user } from "@/db/schema";

import { resolveOpenPhase, startsWithDiagnostic } from "./phases";
import { programDiagnostic } from "./program-diagnostic";
import { DiagnosticAnswerError, DiagnosticIncompleteError } from "./scoring";
import {
  completeDiagnostic,
  findDiagnostic,
  getDiagnosticState,
  getSkillProfile,
  hasCompletedDiagnostic,
  saveDiagnosticAnswers,
  startDiagnostic,
} from "./service";

const integrationTest = process.env.TEST_DATABASE_URL ? it : it.skip;

async function createLearner() {
  const [learner] = await db
    .insert(user)
    .values({ name: "Diagnóstico de integración", email: `${crypto.randomUUID()}@example.test`, emailVerified: true })
    .returning();
  if (!learner) throw new Error("Learner was not created");
  return learner;
}

/** No experience anywhere and the weakest soft-skill answers: every skill at 0. */
const fromZero = Object.fromEntries(
  programDiagnostic.questions
    .filter(({ requires }) => !requires)
    .map((question) => [question.id, [...question.options].sort((left, right) => left.credit - right.credit)[0].id]),
);
const everyBest = Object.fromEntries(
  programDiagnostic.questions.map((question) => [
    question.id,
    [...question.options].sort((left, right) => right.credit - left.credit)[0].id,
  ]),
);

describe("phase policy", () => {
  it("opens the baseline first and the final only after graduating", () => {
    const state = { baselineCompleted: false, finalCompleted: false, programCompleted: false };
    expect(resolveOpenPhase(state)).toBe("baseline");
    expect(resolveOpenPhase({ ...state, programCompleted: true })).toBe("baseline");
    expect(resolveOpenPhase({ ...state, baselineCompleted: true })).toBeNull();
    expect(resolveOpenPhase({ ...state, baselineCompleted: true, programCompleted: true })).toBe("final");
    expect(resolveOpenPhase({ baselineCompleted: true, finalCompleted: true, programCompleted: true })).toBeNull();
  });

  it("makes the baseline part of onboarding for learners, not for the team", () => {
    expect(startsWithDiagnostic(["student"])).toBe(true);
    // An enrollment without a role yet still reaches the program as a learner.
    expect(startsWithDiagnostic([])).toBe(true);
    expect(startsWithDiagnostic(["student", "partner_developer"])).toBe(true);
    expect(startsWithDiagnostic(["student", "instructor"])).toBe(false);
    expect(startsWithDiagnostic(["administrator"])).toBe(false);
    expect(startsWithDiagnostic(["developer_administrator"])).toBe(false);
    expect(startsWithDiagnostic(["curriculum_editor", "student"])).toBe(false);
  });
});

describe("skill diagnostic persistence", () => {
  integrationTest("resumes one attempt per learner and merges saved answers", async () => {
    const learner = await createLearner();
    const opened = await startDiagnostic({ userId: learner.id, phase: "baseline" });
    expect(opened).toMatchObject({ status: "in_progress", answers: {}, diagnosticVersion: programDiagnostic.version });

    await saveDiagnosticAnswers({ userId: learner.id, phase: "baseline", answers: { "tooling.experience": "tried" } });
    await saveDiagnosticAnswers({
      userId: learner.id,
      phase: "baseline",
      answers: { "tooling.experience": "guided", "tooling.fundamentals": "b" },
    });

    const resumed = await startDiagnostic({ userId: learner.id, phase: "baseline" });
    expect(resumed.id).toBe(opened.id);
    expect(resumed.answers).toEqual({ "tooling.experience": "guided", "tooling.fundamentals": "b" });
    const stored = await db.select().from(skillDiagnostics).where(eq(skillDiagnostics.userId, learner.id));
    expect(stored).toHaveLength(1);
  });

  integrationTest("rejects answers that are not in the question bank and leaves the attempt untouched", async () => {
    const learner = await createLearner();
    await startDiagnostic({ userId: learner.id, phase: "baseline" });
    await expect(
      saveDiagnosticAnswers({ userId: learner.id, phase: "baseline", answers: { "tooling.experience": "expert" } }),
    ).rejects.toBeInstanceOf(DiagnosticAnswerError);
    await expect(
      saveDiagnosticAnswers({ userId: crypto.randomUUID(), phase: "baseline", answers: fromZero }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await findDiagnostic(learner.id, "baseline"))?.answers).toEqual({});
  });

  integrationTest("scores once, freezes the attempt and records an audit event", async () => {
    const learner = await createLearner();
    await startDiagnostic({ userId: learner.id, phase: "baseline" });
    await expect(completeDiagnostic({ userId: learner.id, phase: "baseline" })).rejects.toBeInstanceOf(
      DiagnosticIncompleteError,
    );
    expect(await hasCompletedDiagnostic(learner.id, "baseline")).toBe(false);

    // Half saved earlier, the rest sent with the final submit.
    const entries = Object.entries(fromZero);
    await saveDiagnosticAnswers({
      userId: learner.id,
      phase: "baseline",
      answers: Object.fromEntries(entries.slice(0, 8)),
    });
    const completed = await completeDiagnostic({
      userId: learner.id,
      phase: "baseline",
      answers: { ...Object.fromEntries(entries.slice(8)), "javascript.experience": "tried", "javascript.fundamentals": "b", "javascript.applied": "unsure" },
    });
    expect(completed.status).toBe("completed");
    expect(completed.completedAt).toBeInstanceOf(Date);
    expect(completed.results?.skills.find(({ skillId }) => skillId === "javascript")?.score).toBe(40);
    expect(completed.results).toMatchObject({ technical: 5, soft: 0, overall: 3 });
    expect(await hasCompletedDiagnostic(learner.id, "baseline")).toBe(true);

    const again = await completeDiagnostic({ userId: learner.id, phase: "baseline", answers: everyBest });
    expect(again.results).toEqual(completed.results);
    await expect(
      saveDiagnosticAnswers({ userId: learner.id, phase: "baseline", answers: everyBest }),
    ).rejects.toMatchObject({ code: "DIAGNOSTIC_CLOSED", details: { reason: "completed" } });

    const events = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.eventType, "skills.diagnostic_completed"), eq(auditEvents.subjectId, completed.id)));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorUserId: learner.id, metadata: { phase: "baseline", overall: 3 } });
  });

  integrationTest("compares the final diagnostic against the baseline of the same learner only", async () => {
    const learner = await createLearner();
    const other = await createLearner();
    await expect(startDiagnostic({ userId: learner.id, phase: "final" })).rejects.toMatchObject({
      code: "DIAGNOSTIC_CLOSED",
      details: { reason: "baseline-required" },
    });

    expect((await getDiagnosticState({ userId: learner.id, programCompleted: true })).openPhase).toBe("baseline");

    await startDiagnostic({ userId: learner.id, phase: "baseline" });
    // An attempt left in progress does not count as a baseline.
    expect((await getDiagnosticState({ userId: learner.id, programCompleted: false })).openPhase).toBe("baseline");
    await completeDiagnostic({ userId: learner.id, phase: "baseline", answers: fromZero });
    const afterBaseline = await getSkillProfile(learner.id);
    expect(afterBaseline.baseline?.results.overall).toBe(0);
    expect(afterBaseline).toMatchObject({ final: null, comparison: null });
    expect((await getDiagnosticState({ userId: learner.id, programCompleted: false })).openPhase).toBeNull();
    expect((await getDiagnosticState({ userId: learner.id, programCompleted: true })).openPhase).toBe("final");

    await startDiagnostic({ userId: learner.id, phase: "final" });
    await completeDiagnostic({ userId: learner.id, phase: "final", answers: everyBest });
    expect((await getDiagnosticState({ userId: learner.id, programCompleted: true })).openPhase).toBeNull();
    const profile = await getSkillProfile(learner.id);
    expect(profile.final?.results.overall).toBe(100);
    expect(profile.comparison).toMatchObject({ technical: 100, soft: 100, overall: 100 });
    expect(profile.comparison?.skills.every(({ delta }) => delta === 100)).toBe(true);

    expect(await getSkillProfile(other.id)).toEqual({ baseline: null, final: null, comparison: null });
  });

  integrationTest("restarts an in-progress attempt when the question bank changes, never a completed one", async () => {
    const learner = await createLearner();
    const nextVersion = { ...programDiagnostic, version: programDiagnostic.version + 1 };

    await startDiagnostic({ userId: learner.id, phase: "baseline" });
    await saveDiagnosticAnswers({ userId: learner.id, phase: "baseline", answers: { "tooling.experience": "tried" } });
    await expect(
      completeDiagnostic({ userId: learner.id, phase: "baseline", answers: fromZero }, db, nextVersion),
    ).rejects.toMatchObject({ code: "DIAGNOSTIC_CLOSED", details: { reason: "outdated" } });

    const restarted = await startDiagnostic({ userId: learner.id, phase: "baseline" }, db, nextVersion);
    expect(restarted).toMatchObject({ status: "in_progress", answers: {}, diagnosticVersion: nextVersion.version });

    const completed = await completeDiagnostic({ userId: learner.id, phase: "baseline", answers: fromZero }, db, nextVersion);
    const reopened = await startDiagnostic({ userId: learner.id, phase: "baseline" }, db, {
      ...nextVersion,
      version: nextVersion.version + 1,
    });
    expect(reopened).toMatchObject({ status: "completed", diagnosticVersion: nextVersion.version });
    expect(reopened.results).toEqual(completed.results);
  });
});
