import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import {
  enrollments,
  evaluationRuns,
  mentoringAssignments,
  organizations,
  programVersions,
  roleAssignments,
  submissions,
  user,
} from "@/db/schema";
import {
  addMenteeFollowUpNote,
  assignDirectMentor,
  endDirectMentorAssignment,
  getMenteeDetail,
  getUserMentoringSummary,
  listMentorWorkloads,
  listUnmentoredSelfPacedStudents,
  reassignDirectMentor,
  reviewMenteeSubmission,
  toggleMenteeFollowUpNoteResolution,
} from "./service";

const integrationTest = process.env.TEST_DATABASE_URL ? it : it.skip;

describe("direct mentoring service", () => {
  integrationTest("assigns an instructor to a self-paced student", async () => {
    const [organization] = await db.select().from(organizations).limit(1);
    if (!organization) throw new Error("Seeded organization is required");
    const [administrator, mentor, student] = await db
      .insert(user)
      .values([
        { name: "Admin mentoría", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
        { name: "Mentor directo", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
        { name: "Estudiante autodidacta", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
      ])
      .returning();
    if (!administrator || !mentor || !student) throw new Error("Test users were not created");
    await db.insert(roleAssignments).values([
      { userId: administrator.id, organizationId: organization.id, role: "administrator" },
      { userId: mentor.id, organizationId: organization.id, role: "instructor" },
      { userId: student.id, organizationId: organization.id, role: "student" },
    ]);
    const [version] = await db.select({ id: programVersions.id }).from(programVersions).limit(1);
    if (!version) throw new Error("Seeded program version is required");
    await db.insert(enrollments).values({
      userId: student.id,
      programVersionId: version.id,
      mode: "self_paced",
      status: "active",
    });

    const assignment = await assignDirectMentor(organization.id, student.id, mentor.id, administrator.id);
    expect(assignment.studentUserId).toBe(student.id);
    expect(assignment.mentorUserId).toBe(mentor.id);

    const assignments = await db
      .select()
      .from(mentoringAssignments)
      .where(and(eq(mentoringAssignments.studentUserId, student.id), eq(mentoringAssignments.status, "active")));
    expect(assignments).toHaveLength(1);
    expect((await listUnmentoredSelfPacedStudents(organization.id)).some(({ id }) => id === student.id)).toBe(false);
    await endDirectMentorAssignment(organization.id, assignment.id, administrator.id);
    expect(
      (await db.select().from(mentoringAssignments).where(eq(mentoringAssignments.id, assignment.id)))[0]?.status,
    ).toBe("ended");
    expect((await listUnmentoredSelfPacedStudents(organization.id)).some(({ id }) => id === student.id)).toBe(true);
  });

  integrationTest(
    "supports atomic reassignment, self-paced follow-up notes, submission reviews, and mentor scope",
    async () => {
      const [organization] = await db.select().from(organizations).limit(1);
      if (!organization) throw new Error("Seeded organization is required");
      const [version] = await db
        .select({ id: programVersions.id, version: programVersions.version })
        .from(programVersions)
        .limit(1);
      if (!version) throw new Error("Seeded program version is required");

      const [administrator, mentorA, mentorB, student] = await db
        .insert(user)
        .values([
          { name: "Admin coordinación", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
          { name: "Mentor A", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
          { name: "Mentor B", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
          { name: "Autodidacta seguimiento", email: `${crypto.randomUUID()}@example.test`, emailVerified: true },
        ])
        .returning();
      if (!administrator || !mentorA || !mentorB || !student) throw new Error("Users were not created");

      await db.insert(roleAssignments).values([
        { userId: administrator.id, organizationId: organization.id, role: "administrator" },
        { userId: mentorA.id, organizationId: organization.id, role: "instructor" },
        { userId: mentorB.id, organizationId: organization.id, role: "instructor" },
        { userId: student.id, organizationId: organization.id, role: "student" },
      ]);

      const [enrollment] = await db
        .insert(enrollments)
        .values({
          userId: student.id,
          programVersionId: version.id,
          mode: "self_paced",
          status: "active",
        })
        .returning();
      if (!enrollment) throw new Error("Enrollment was not created");

      const [submission] = await db
        .insert(submissions)
        .values({
          enrollmentId: enrollment.id,
          projectId: "week-01-project",
          projectVersion: version.version,
          attempt: 1,
          status: "submitted",
          repositoryUrl: "https://github.com/example/repo",
          commitSha: "a".repeat(40),
        })
        .returning();
      if (!submission) throw new Error("Submission was not created");

      const [run] = await db
        .insert(evaluationRuns)
        .values({
          submissionId: submission.id,
          rubricId: "week-01-rubric",
          rubricVersion: "1.0.0",
          evaluatorVersion: "1.0.0",
          idempotencyKey: `test-${crypto.randomUUID()}`,
          status: "needs_review",
        })
        .returning();
      if (!run) throw new Error("Evaluation run was not created");

      const first = await assignDirectMentor(organization.id, student.id, mentorA.id, administrator.id);

      // Unassigned mentor B cannot inspect student detail.
      await expect(getMenteeDetail(mentorB.id, organization.id, student.id)).rejects.toMatchObject({
        code: "AUTHORIZATION_DENIED",
      });

      // Mentor A adds a self-paced note (cohortId = null) and resolves it.
      const note = await addMenteeFollowUpNote(mentorA.id, organization.id, {
        studentUserId: student.id,
        category: "technical_support",
        note: "Revisamos la estructura del repositorio y los commits.",
        followUpAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      });
      expect(note.cohortId).toBeNull();
      expect(note.resolvedAt).toBeNull();

      await toggleMenteeFollowUpNoteResolution(mentorA.id, organization.id, note.id, true);

      // Mentor A reviews the self-paced submission.
      await reviewMenteeSubmission(mentorA.id, organization.id, {
        studentUserId: student.id,
        evaluationRunId: run.id,
        outcome: "passed",
        reason: "Cumple con todos los criterios requeridos del proyecto.",
      });

      const detailBeforeReassign = await getMenteeDetail(mentorA.id, organization.id, student.id);
      expect(detailBeforeReassign.notes.find((item) => item.id === note.id)?.resolvedAt).not.toBeNull();
      expect(detailBeforeReassign.reviewable[0]?.evaluationStatus).toBe("passed");

      // Reassign atomically from Mentor A to Mentor B.
      const reassigned = await reassignDirectMentor(
        organization.id,
        first.id,
        mentorB.id,
        administrator.id,
      );
      expect(reassigned.assignment.mentorUserId).toBe(mentorB.id);

      const summary = await getUserMentoringSummary(organization.id, student.id);
      expect(summary.activeMentors).toHaveLength(1);
      expect(summary.activeMentors[0]?.mentorId).toBe(mentorB.id);

      const workloads = await listMentorWorkloads(organization.id);
      const mentorALoad = workloads.find((item) => item.id === mentorA.id);
      const mentorBLoad = workloads.find((item) => item.id === mentorB.id);
      expect(mentorALoad?.activeMentees).toBe(0);
      expect(mentorBLoad?.activeMentees).toBe(1);
    },
    20_000,
  );
});
