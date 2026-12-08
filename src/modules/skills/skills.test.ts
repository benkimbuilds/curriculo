import { describe, expect, it } from "vitest";

import { getCurriculumLesson, listCurriculumWeeks } from "@/modules/curriculum";

import { programDiagnostic, UNSURE_OPTION_ID } from "./program-diagnostic";
import { getSkill, listSkillsByCategory, skills } from "./taxonomy";
import { skillIds } from "./types";

const guidedWeeks = listCurriculumWeeks().map(({ week }) => week);
const questionsOf = (skillId: string) => programDiagnostic.questions.filter((question) => question.skillId === skillId);

describe("skill map", () => {
  it("defines eight technical and four soft skills in radar order", () => {
    expect(skills.map(({ id }) => id)).toEqual([...skillIds]);
    expect(listSkillsByCategory("technical")).toHaveLength(8);
    expect(listSkillsByCategory("soft")).toHaveLength(4);
    expect(skills.findIndex(({ category }) => category === "soft")).toBe(8);
    for (const skill of skills) {
      expect(skill.shortLabel.length, skill.id).toBeLessThanOrEqual(18);
    }
  });

  it("develops every guided week through at least one skill", () => {
    expect(guidedWeeks).toHaveLength(12);
    const developed = new Set(skills.flatMap(({ weeks }) => weeks));
    expect([...developed].sort((left, right) => left - right)).toEqual(guidedWeeks);
  });
});

describe("program diagnostic", () => {
  it("has unique, well-formed questions", () => {
    const ids = programDiagnostic.questions.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const question of programDiagnostic.questions) {
      expect(question.weight, question.id).toBeGreaterThan(0);
      expect(question.prompt.trim().length, question.id).toBeGreaterThan(10);
      const optionIds = question.options.map(({ id }) => id);
      expect(new Set(optionIds).size, question.id).toBe(optionIds.length);
      for (const option of question.options) {
        expect(option.credit, `${question.id}:${option.id}`).toBeGreaterThanOrEqual(0);
        expect(option.credit, `${question.id}:${option.id}`).toBeLessThanOrEqual(1);
      }
      // Every question can be answered at both ends of the scale.
      expect(Math.min(...question.options.map(({ credit }) => credit)), question.id).toBe(0);
      expect(Math.max(...question.options.map(({ credit }) => credit)), question.id).toBe(1);
    }
  });

  it("checks each technical skill with experience plus two knowledge questions", () => {
    for (const skill of listSkillsByCategory("technical")) {
      const [experience, ...checks] = questionsOf(skill.id);
      expect(experience.kind, skill.id).toBe("experience");
      expect(checks.map(({ kind }) => kind), skill.id).toEqual(["knowledge", "knowledge"]);
      for (const check of checks) {
        expect(check.requires, check.id).toBe(experience.id);
        expect(check.options.filter(({ credit }) => credit === 1), check.id).toHaveLength(1);
        expect(check.options.at(-1), check.id).toMatchObject({ id: UNSURE_OPTION_ID, credit: 0 });
      }
    }
  });

  it("checks each soft skill with a situation and a habit", () => {
    for (const skill of listSkillsByCategory("soft")) {
      const kinds = questionsOf(skill.id).map(({ kind }) => kind);
      expect(kinds, skill.id).toEqual(["situational", "habit"]);
      expect(questionsOf(skill.id).every(({ requires }) => requires === undefined), skill.id).toBe(true);
    }
  });

  it("spreads correct answers across option positions", () => {
    const positions = programDiagnostic.questions
      .filter(({ kind }) => kind === "knowledge")
      .map(({ options }) => options.findIndex(({ credit }) => credit === 1));
    for (const position of [0, 1, 2, 3]) {
      expect(positions.filter((value) => value === position), `position ${position}`).toHaveLength(4);
    }
  });

  it("traces every knowledge and situational question to published lessons of its skill", () => {
    const tracedWeeks = new Set<number>();
    for (const question of programDiagnostic.questions) {
      if (question.kind === "experience" || question.kind === "habit") {
        expect(question.lessonIds, question.id).toEqual([]);
        continue;
      }
      expect(question.lessonIds.length, question.id).toBeGreaterThan(0);
      for (const lessonId of question.lessonIds) {
        const lesson = getCurriculumLesson(lessonId);
        expect(lesson, `${question.id} -> ${lessonId}`).toBeDefined();
        expect(getSkill(question.skillId).weeks, `${question.id} -> ${lessonId}`).toContain(lesson!.week);
        tracedWeeks.add(lesson!.week);
      }
    }
    expect([...tracedWeeks].sort((left, right) => left - right)).toEqual(guidedWeeks);
  });
});
