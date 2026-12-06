import { describe, expect, it } from "vitest";

import { programDiagnostic, UNSURE_OPTION_ID } from "./program-diagnostic";
import {
  compareSkillResults,
  DiagnosticAnswerError,
  DiagnosticIncompleteError,
  getSkillLevel,
  listPendingQuestionIds,
  parseDiagnosticAnswers,
  scoreDiagnostic,
  toPublicDiagnostic,
} from "./scoring";
import type { DiagnosticQuestion, SkillResults } from "./types";

const pickBy = (question: DiagnosticQuestion, direction: "best" | "worst") =>
  [...question.options].sort((left, right) =>
    direction === "best" ? right.credit - left.credit : left.credit - right.credit,
  )[0].id;

/** Answers every question with its highest- or lowest-credit option. */
function answerAll(direction: "best" | "worst"): Record<string, string> {
  return Object.fromEntries(programDiagnostic.questions.map((question) => [question.id, pickBy(question, direction)]));
}

/** A learner starting from zero: no experience anywhere, weakest soft-skill answers. */
function answerFromZero(): Record<string, string> {
  return Object.fromEntries(
    programDiagnostic.questions
      .filter(({ requires }) => !requires)
      .map((question) => [question.id, pickBy(question, "worst")]),
  );
}

const scoreOf = (results: SkillResults, skillId: string) =>
  results.skills.find((entry) => entry.skillId === skillId)?.score;

describe("diagnostic completeness", () => {
  it("asks 16 questions before any answer and 32 once every skill has experience", () => {
    expect(listPendingQuestionIds(programDiagnostic, {})).toHaveLength(16);
    const experienced = Object.fromEntries(
      programDiagnostic.questions.filter(({ kind }) => kind === "experience").map(({ id }) => [id, "tried"]),
    );
    const pending = listPendingQuestionIds(programDiagnostic, experienced);
    expect(pending).toHaveLength(24);
    expect(Object.keys(experienced).length + pending.length).toBe(programDiagnostic.questions.length);
  });

  it("opens the knowledge checks of a skill only when there is experience", () => {
    expect(listPendingQuestionIds(programDiagnostic, { "tooling.experience": "never" })).not.toContain(
      "tooling.fundamentals",
    );
    const pending = listPendingQuestionIds(programDiagnostic, { "tooling.experience": "tried" });
    expect(pending).toEqual(expect.arrayContaining(["tooling.fundamentals", "tooling.applied"]));
    expect(pending).not.toContain("javascript.fundamentals");
  });

  it("refuses to score while questions are pending", () => {
    const answers = answerFromZero();
    delete answers["product.habit"];
    expect(() => scoreDiagnostic(programDiagnostic, answers)).toThrow(DiagnosticIncompleteError);

    let failure: unknown;
    try {
      scoreDiagnostic(programDiagnostic, { ...answers, "ai.experience": "guided" });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DiagnosticIncompleteError);
    expect((failure as DiagnosticIncompleteError).pendingQuestionIds).toEqual([
      "ai.fundamentals",
      "ai.applied",
      "product.habit",
    ]);
  });
});

describe("diagnostic scoring", () => {
  it("scores a learner starting from zero at 0 and a fluent one at 100 on every skill", () => {
    const fromZero = scoreDiagnostic(programDiagnostic, answerFromZero());
    expect(fromZero.skills).toHaveLength(12);
    expect(fromZero.skills.every(({ score }) => score === 0)).toBe(true);
    expect(fromZero).toMatchObject({ technical: 0, soft: 0, overall: 0 });

    const fluent = scoreDiagnostic(programDiagnostic, answerAll("best"));
    expect(fluent.skills.every(({ score }) => score === 100)).toBe(true);
    expect(fluent).toMatchObject({ technical: 100, soft: 100, overall: 100 });
  });

  it("weights experience 30%, fundamentals 30% and applied knowledge 40%", () => {
    const base = answerFromZero();
    const score = (answers: Record<string, string>) =>
      scoreOf(scoreDiagnostic(programDiagnostic, { ...base, ...answers }), "tooling");

    const unsure = { "tooling.fundamentals": UNSURE_OPTION_ID, "tooling.applied": UNSURE_OPTION_ID };
    expect(score({ "tooling.experience": "tried", ...unsure })).toBe(10);
    expect(score({ "tooling.experience": "fluent", ...unsure })).toBe(30);
    expect(score({ "tooling.experience": "guided", "tooling.fundamentals": "b", "tooling.applied": "b" })).toBe(50);
    expect(score({ "tooling.experience": "tried", "tooling.fundamentals": "a", "tooling.applied": "a" })).toBe(50);
    expect(score({ "tooling.experience": "tried", "tooling.fundamentals": "b", "tooling.applied": "a" })).toBe(80);
  });

  it("ignores knowledge answers left behind after experience goes back to never", () => {
    const results = scoreDiagnostic(programDiagnostic, {
      ...answerFromZero(),
      "tooling.fundamentals": "b",
      "tooling.applied": "a",
    });
    expect(scoreOf(results, "tooling")).toBe(0);
  });

  it("gives soft skills partial credit for situations and habits", () => {
    const results = scoreDiagnostic(programDiagnostic, {
      ...answerFromZero(),
      "problem-solving.situation": "a",
      "problem-solving.habit": "rarely",
      "collaboration.situation": "c",
      "collaboration.habit": "sometimes",
    });
    expect(scoreOf(results, "problem-solving")).toBe(43);
    expect(scoreOf(results, "collaboration")).toBe(87);
    expect(results.soft).toBe(33);
    expect(results.technical).toBe(0);
    expect(results.overall).toBe(11);
  });

  it("names four levels with inclusive lower bounds", () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map((score) => getSkillLevel(score).id)).toEqual([
      "starting",
      "starting",
      "developing",
      "developing",
      "capable",
      "capable",
      "strong",
      "strong",
    ]);
  });

  it("reports growth per skill and per category", () => {
    const baseline = scoreDiagnostic(programDiagnostic, answerFromZero());
    const final = scoreDiagnostic(programDiagnostic, {
      ...answerAll("best"),
      "ai.experience": "never",
      "product.situation": "b",
      "product.habit": "never",
    });
    const comparison = compareSkillResults(baseline, final);
    expect(comparison.skills).toHaveLength(12);
    expect(comparison.skills.find(({ skillId }) => skillId === "javascript")).toEqual({
      skillId: "javascript",
      baseline: 0,
      final: 100,
      delta: 100,
    });
    expect(comparison.skills.find(({ skillId }) => skillId === "ai")?.delta).toBe(0);
    expect(comparison).toMatchObject({ technical: 88, soft: 75, overall: 83 });
  });
});

describe("untrusted answers", () => {
  it("accepts known question and option ids", () => {
    const answers = { "tooling.experience": "guided", "tooling.fundamentals": UNSURE_OPTION_ID };
    expect(parseDiagnosticAnswers(programDiagnostic, answers)).toEqual(answers);
    expect(parseDiagnosticAnswers(programDiagnostic, {})).toEqual({});
  });

  it("rejects anything that is not a known question with one of its options", () => {
    const invalid: unknown[] = [
      null,
      "tooling.experience",
      ["tooling.experience"],
      { "tooling.unknown": "never" },
      { "tooling.experience": "expert" },
      { "tooling.experience": 3 },
      { "tooling.experience": UNSURE_OPTION_ID },
      JSON.parse('{"__proto__":"never"}'),
    ];
    for (const input of invalid) {
      expect(() => parseDiagnosticAnswers(programDiagnostic, input), JSON.stringify(input)).toThrow(
        DiagnosticAnswerError,
      );
    }
  });
});

describe("public projection", () => {
  it("keeps prompts and options but never the answer key", () => {
    const questions = toPublicDiagnostic(programDiagnostic);
    expect(questions.map(({ id }) => id)).toEqual(programDiagnostic.questions.map(({ id }) => id));
    expect(JSON.stringify(questions)).not.toMatch(/credit|weight|lessonIds/);
    expect(questions.find(({ id }) => id === "javascript.fundamentals")).toMatchObject({
      code: expect.stringContaining("console.log(total)"),
      options: expect.arrayContaining([{ id: UNSURE_OPTION_ID, label: "Aún no lo sé" }]),
      requires: { questionId: "javascript.experience", optionIds: ["tried", "guided", "fluent"] },
    });
    expect(questions.find(({ id }) => id === "product.habit")?.requires).toBeUndefined();
  });
});
