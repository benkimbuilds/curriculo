import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";

import { syncStudentCompletion } from "@/app/(app)/programa/student-service";
import { db, type Database } from "@/db";
import {
  cohortMemberships,
  cohorts,
  cohortStaffAssignments,
  enrollments,
  evaluationOverrides,
  evaluationResults,
  evaluationRuns,
  interventionNotes,
  lessonProgress,
  mentoringAssignments,
  profiles,
  roleAssignments,
  submissions,
  user,
} from "@/db/schema";
import { recordAuditEvent } from "@/modules/audit/service";
import { canManageCohort } from "@/modules/authorization/policy";
import { loadAuthorizationContext, requirePermission } from "@/modules/authorization/service";
import { getRequiredLessonIds, listCurriculumWeeks } from "@/modules/curriculum";
import { deriveActivityStatus } from "@/modules/staff/roster-service";
import type { ActivityStatus, InterventionCategory } from "@/modules/staff/types";
import { AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";

export type DirectMentorAssignment = typeof mentoringAssignments.$inferSelect;
export type UnmentoredSelfPacedStudent = {
  id: string;
  name: string;
  email: string;
};

export type MenteeAttentionReason =
  | "inactive"
  | "no_activity"
  | "needs_review"
  | "evaluation_failed"
  | "overdue_followup";

export type MenteeProgressSignals = {
  completedLessons: number;
  totalLessons: number;
  percent: number;
  currentWeekNumber: number;
  lastActivityAt: Date | null;
  activityStatus: ActivityStatus;
  pendingReviewCount: number;
  failedEvaluationCount: number;
  submittedProjectsCount: number;
  openFollowUpCount: number;
  nextFollowUpAt: Date | null;
  overdueFollowUp: boolean;
  attentionReasons: MenteeAttentionReason[];
  needsAttention: boolean;
};

export type MentoringAssignmentRecord = {
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  mentorId: string;
  mentorName: string;
  mentorEmail: string;
  cohortId: string | null;
  cohortName: string | null;
  enrollmentId: string | null;
  mode: "self_paced" | "facilitated";
  assignedAt: Date;
  signals: MenteeProgressSignals;
};

export type UnmentoredStudentRecord = {
  id: string;
  name: string;
  email: string;
  enrolledAt: Date;
  signals: MenteeProgressSignals;
};

export type MentorWorkloadRecord = {
  id: string;
  name: string;
  email: string;
  activeMentees: number;
  selfPacedMentees: number;
  cohortMentees: number;
  needingAttention: number;
  pendingReviews: number;
  staffedCohorts: number;
};

export type MentoringHubView = "mis-mentees" | "sin-mentor" | "asignaciones" | "carga";
export type MentoringHealthFilter = "all" | "attention" | "review" | "ok";
export type MentoringModeFilter = "all" | "self_paced" | "facilitated";

export type MentoringHubData = {
  canManageAll: boolean;
  isInstructor: boolean;
  activeView: MentoringHubView;
  kpis: {
    myMenteesCount: number;
    mySelfPacedCount: number;
    myCohortCount: number;
    myActiveCount: number;
    myAttentionCount: number;
    myPendingReviewCount: number;
    allAssignmentsCount: number;
    allSelfPacedCount: number;
    allCohortCount: number;
    allActiveCount: number;
    allAttentionCount: number;
    allPendingReviewCount: number;
    unmentoredCount: number;
    availableMentorsCount: number;
  };
  myMentees: {
    items: MentoringAssignmentRecord[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  unmentored: {
    items: UnmentoredStudentRecord[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  allAssignments: {
    items: MentoringAssignmentRecord[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  workloads: MentorWorkloadRecord[];
};

export type MenteeNoteRecord = {
  id: string;
  cohortId: string | null;
  studentUserId: string;
  authorUserId: string;
  authorName: string;
  category: InterventionCategory;
  note: string;
  followUpAt: Date | null;
  overdue: boolean;
  resolvedAt: Date | null;
  createdAt: Date;
};

export type MenteeReviewableSubmission = {
  submissionId: string;
  evaluationRunId: string;
  projectId: string;
  attempt: number;
  submissionStatus: typeof submissions.$inferSelect.status;
  evaluationStatus: typeof evaluationRuns.$inferSelect.status;
  repositoryUrl: string;
  deploymentUrl: string | null;
  submittedAt: Date;
  evidence: Array<{ criterionId: string; passed: boolean | null; message: string }>;
};

export type MenteeTimelineEvent = {
  id: string;
  type: "lesson" | "submission" | "evaluation" | "intervention";
  occurredAt: Date;
  title: string;
  detail: string;
};

export type MenteeDetail = {
  student: {
    id: string;
    name: string;
    email: string;
    enrolledAt: Date | null;
  };
  assignment: {
    id: string;
    mentorId: string;
    mentorName: string;
    mentorEmail: string;
    cohortId: string | null;
    cohortName: string | null;
    mode: "self_paced" | "facilitated";
    assignedAt: Date;
  } | null;
  canManageAll: boolean;
  canReassignOrEnd: boolean;
  signals: MenteeProgressSignals;
  reviewable: MenteeReviewableSubmission[];
  notes: MenteeNoteRecord[];
  events: MenteeTimelineEvent[];
  availableMentors: MentorWorkloadRecord[];
};

export type UserMentoringSummary = {
  activeMentors: Array<{
    assignmentId: string;
    mentorId: string;
    mentorName: string;
    mentorEmail: string;
    cohortId: string | null;
    cohortName: string | null;
    assignedAt: Date;
  }>;
  activeMentees: Array<{
    assignmentId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    cohortId: string | null;
    cohortName: string | null;
    assignedAt: Date;
  }>;
};

const VALID_INTERVENTION_CATEGORIES = new Set<InterventionCategory>([
  "academic_support",
  "attendance_follow_up",
  "technical_support",
  "wellbeing_check_in",
  "accommodation",
  "other",
]);

function decodeNote(note: string): { category: InterventionCategory; text: string } {
  const match = note.match(/^\[([a-z_]+)]\s([\s\S]*)$/);
  return match && VALID_INTERVENTION_CATEGORIES.has(match[1] as InterventionCategory)
    ? { category: match[1] as InterventionCategory, text: match[2] }
    : { category: "other", text: note };
}

function newestDate(dates: readonly (Date | null | undefined)[]): Date | null {
  const timestamps = dates.flatMap((date) => (date ? [date.getTime()] : []));
  return timestamps.length ? new Date(Math.max(...timestamps)) : null;
}

function latestBy<T>(
  rows: readonly T[],
  key: (value: T) => string,
  date: (value: T) => Date,
): Map<string, T> {
  const result = new Map<string, T>();
  for (const row of rows) {
    const current = result.get(key(row));
    if (!current || date(row) > date(current)) result.set(key(row), row);
  }
  return result;
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    totalCount,
    page: safePage,
    pageSize,
    totalPages,
  };
}

function isOrgAdmin(roles: readonly string[]): boolean {
  return roles.includes("administrator") || roles.includes("developer_administrator");
}

async function requireOrganizationUser(
  organizationId: string,
  userId: string,
  role: "student" | "instructor",
  database: Database,
) {
  const [account] = await database
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .innerJoin(
      roleAssignments,
      and(
        eq(roleAssignments.userId, user.id),
        eq(roleAssignments.organizationId, organizationId),
        eq(roleAssignments.role, role),
      ),
    )
    .where(and(eq(user.id, userId), eq(user.isActive, true), eq(user.emailVerified, true)))
    .limit(1);
  if (!account) throw new ResourceNotFoundError(role === "student" ? "Student" : "Mentor");
  return account;
}

async function assertMenteeAccess(
  actorUserId: string,
  organizationId: string,
  studentUserId: string,
  database: Database,
) {
  const actor = await requirePermission(actorUserId, organizationId, "mentoring:manage", database);
  const admin = isOrgAdmin(actor.organizationRoles);
  if (admin) return { actor, admin };

  const [directAssignment] = await database
    .select({ id: mentoringAssignments.id })
    .from(mentoringAssignments)
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.mentorUserId, actorUserId),
        eq(mentoringAssignments.studentUserId, studentUserId),
        eq(mentoringAssignments.status, "active"),
      ),
    )
    .limit(1);
  if (directAssignment) return { actor, admin: false };

  // Also allow if the instructor staffs an active cohort where the student is enrolled.
  const studentCohorts = await database
    .select({ cohortId: cohortMemberships.cohortId })
    .from(cohortMemberships)
    .where(and(eq(cohortMemberships.userId, studentUserId), eq(cohortMemberships.status, "active")));
  if (studentCohorts.some(({ cohortId }) => canManageCohort(actor, cohortId))) {
    return { actor, admin: false };
  }

  throw new AuthorizationDeniedError("mentoring:manage");
}

async function computeStudentSignalsMap(
  targets: Array<{ key: string; studentId: string; enrollmentId?: string | null }>,
  database: Database,
  now = new Date(),
): Promise<Map<string, MenteeProgressSignals>> {
  const result = new Map<string, MenteeProgressSignals>();
  if (!targets.length) return result;

  const studentIds = [...new Set(targets.map((target) => target.studentId))];
  const curriculumWeeks = listCurriculumWeeks({ locale: "es-MX" });
  const requiredLessonIds = getRequiredLessonIds("es-MX");
  const totalLessons = requiredLessonIds.length;
  const requiredSet = new Set(requiredLessonIds);

  const [allEnrollments, openNotes] = await Promise.all([
    database
      .select({
        id: enrollments.id,
        userId: enrollments.userId,
        mode: enrollments.mode,
        status: enrollments.status,
        enrolledAt: enrollments.enrolledAt,
      })
      .from(enrollments)
      .where(inArray(enrollments.userId, studentIds))
      .orderBy(desc(enrollments.enrolledAt)),
    database
      .select({
        studentUserId: interventionNotes.studentUserId,
        followUpAt: interventionNotes.followUpAt,
      })
      .from(interventionNotes)
      .where(and(inArray(interventionNotes.studentUserId, studentIds), isNull(interventionNotes.resolvedAt))),
  ]);

  const fallbackEnrollmentByStudent = new Map<string, string>();
  for (const row of allEnrollments) {
    if (row.status === "active" && !fallbackEnrollmentByStudent.has(row.userId)) {
      fallbackEnrollmentByStudent.set(row.userId, row.id);
    }
  }
  for (const row of allEnrollments) {
    if (!fallbackEnrollmentByStudent.has(row.userId)) {
      fallbackEnrollmentByStudent.set(row.userId, row.id);
    }
  }

  const resolvedEnrollmentIds = [
    ...new Set(
      targets
        .map((target) => target.enrollmentId ?? fallbackEnrollmentByStudent.get(target.studentId))
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [lessons, attempts] = resolvedEnrollmentIds.length
    ? await Promise.all([
        database
          .select({
            enrollmentId: lessonProgress.enrollmentId,
            lessonId: lessonProgress.lessonId,
            state: lessonProgress.state,
            updatedAt: lessonProgress.updatedAt,
          })
          .from(lessonProgress)
          .where(inArray(lessonProgress.enrollmentId, resolvedEnrollmentIds)),
        database
          .select({
            id: submissions.id,
            enrollmentId: submissions.enrollmentId,
            projectId: submissions.projectId,
            status: submissions.status,
            submittedAt: submissions.submittedAt,
            updatedAt: submissions.updatedAt,
          })
          .from(submissions)
          .where(inArray(submissions.enrollmentId, resolvedEnrollmentIds)),
      ])
    : [[], []];

  const submissionIds = attempts.map(({ id }) => id);
  const runs = submissionIds.length
    ? await database
        .select({
          id: evaluationRuns.id,
          submissionId: evaluationRuns.submissionId,
          status: evaluationRuns.status,
          createdAt: evaluationRuns.createdAt,
        })
        .from(evaluationRuns)
        .where(inArray(evaluationRuns.submissionId, submissionIds))
    : [];

  const runIds = runs.map(({ id }) => id);
  const overrides = runIds.length
    ? await database
        .select({ evaluationRunId: evaluationOverrides.evaluationRunId })
        .from(evaluationOverrides)
        .where(inArray(evaluationOverrides.evaluationRunId, runIds))
    : [];
  const overriddenRunIds = new Set(overrides.map(({ evaluationRunId }) => evaluationRunId));
  const latestRunBySubmission = latestBy(
    runs,
    ({ submissionId }) => submissionId,
    ({ createdAt }) => createdAt,
  );

  const lessonsByEnrollment = new Map<string, typeof lessons>();
  for (const row of lessons) {
    const list = lessonsByEnrollment.get(row.enrollmentId);
    if (list) list.push(row);
    else lessonsByEnrollment.set(row.enrollmentId, [row]);
  }

  const attemptsByEnrollment = new Map<string, typeof attempts>();
  for (const row of attempts) {
    const list = attemptsByEnrollment.get(row.enrollmentId);
    if (list) list.push(row);
    else attemptsByEnrollment.set(row.enrollmentId, [row]);
  }

  const notesByStudent = new Map<string, typeof openNotes>();
  for (const row of openNotes) {
    const list = notesByStudent.get(row.studentUserId);
    if (list) list.push(row);
    else notesByStudent.set(row.studentUserId, [row]);
  }

  for (const target of targets) {
    const enrollmentId = target.enrollmentId ?? fallbackEnrollmentByStudent.get(target.studentId);
    const enrollmentLessons = enrollmentId ? (lessonsByEnrollment.get(enrollmentId) ?? []) : [];
    const enrollmentAttempts = enrollmentId ? (attemptsByEnrollment.get(enrollmentId) ?? []) : [];
    const studentNotes = notesByStudent.get(target.studentId) ?? [];

    const completedSet = new Set(
      enrollmentLessons
        .filter(({ state, lessonId }) => (state === "completed" || state === "passed") && requiredSet.has(lessonId))
        .map(({ lessonId }) => lessonId),
    );
    const completedLessons = completedSet.size;
    const percent = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;

    let currentWeekNumber = curriculumWeeks.at(-1)?.week ?? 1;
    for (const week of curriculumWeeks) {
      const weekRequired = week.modules
        .flatMap((module) => module.lessons)
        .filter((lesson) => lesson.required);
      if (weekRequired.some((lesson) => !completedSet.has(lesson.id))) {
        currentWeekNumber = week.week;
        break;
      }
    }

    const latestAttemptByProject = latestBy(
      enrollmentAttempts,
      ({ projectId }) => projectId,
      ({ submittedAt }) => submittedAt,
    );

    let pendingReviewCount = 0;
    let failedEvaluationCount = 0;
    for (const attempt of latestAttemptByProject.values()) {
      const latestRun = latestRunBySubmission.get(attempt.id);
      if (!latestRun || overriddenRunIds.has(latestRun.id)) continue;
      if (latestRun.status === "needs_review") pendingReviewCount += 1;
      else if (latestRun.status === "failed" || latestRun.status === "error") failedEvaluationCount += 1;
    }

    const lastActivityAt = newestDate([
      ...enrollmentLessons.map(({ updatedAt }) => updatedAt),
      ...enrollmentAttempts.map(({ updatedAt }) => updatedAt),
    ]);
    const activityStatus = deriveActivityStatus(lastActivityAt, now, 7);

    const datedFollowUps = studentNotes
      .map((note) => note.followUpAt)
      .filter((date): date is Date => Boolean(date))
      .sort((a, b) => a.getTime() - b.getTime());
    const nextFollowUpAt = datedFollowUps[0] ?? null;
    const overdueFollowUp = Boolean(nextFollowUpAt && nextFollowUpAt.getTime() <= now.getTime());

    const attentionReasons: MenteeAttentionReason[] = [];
    if (pendingReviewCount > 0) attentionReasons.push("needs_review");
    if (failedEvaluationCount > 0) attentionReasons.push("evaluation_failed");
    if (overdueFollowUp) attentionReasons.push("overdue_followup");
    if (activityStatus === "no_activity") attentionReasons.push("no_activity");
    else if (activityStatus === "inactive") attentionReasons.push("inactive");

    result.set(target.key, {
      completedLessons,
      totalLessons,
      percent,
      currentWeekNumber,
      lastActivityAt,
      activityStatus,
      pendingReviewCount,
      failedEvaluationCount,
      submittedProjectsCount: latestAttemptByProject.size,
      openFollowUpCount: studentNotes.length,
      nextFollowUpAt,
      overdueFollowUp,
      attentionReasons,
      needsAttention: attentionReasons.length > 0,
    });
  }

  return result;
}

export async function assignCohortDirectMentor(
  cohortId: string,
  studentUserId: string,
  mentorUserId: string,
  actorUserId: string,
  database: Database = db,
): Promise<DirectMentorAssignment> {
  const [cohort] = await database
    .select({ organizationId: cohorts.organizationId })
    .from(cohorts)
    .where(eq(cohorts.id, cohortId))
    .limit(1);
  if (!cohort) throw new ResourceNotFoundError("Cohort");
  await requirePermission(actorUserId, cohort.organizationId, "mentoring:manage", database);
  if (studentUserId === mentorUserId) throw new Error("MENTOR_STUDENT_SAME_USER");
  await requireOrganizationUser(cohort.organizationId, studentUserId, "student", database);
  await requireOrganizationUser(cohort.organizationId, mentorUserId, "instructor", database);

  return database.transaction(async (transaction) => {
    const [membership] = await transaction
      .select({ enrollmentId: cohortMemberships.enrollmentId })
      .from(cohortMemberships)
      .where(
        and(
          eq(cohortMemberships.cohortId, cohortId),
          eq(cohortMemberships.userId, studentUserId),
          eq(cohortMemberships.status, "active"),
        ),
      )
      .limit(1);
    if (!membership) throw new ResourceNotFoundError("Cohort membership");

    const activeAssignments = await transaction
      .select()
      .from(mentoringAssignments)
      .where(
        and(
          eq(mentoringAssignments.organizationId, cohort.organizationId),
          eq(mentoringAssignments.cohortId, cohortId),
          eq(mentoringAssignments.studentUserId, studentUserId),
          eq(mentoringAssignments.status, "active"),
        ),
      );
    const current = activeAssignments.find(({ mentorUserId: currentMentor }) => currentMentor === mentorUserId);
    if (current && activeAssignments.length === 1) return current;

    for (const assignment of activeAssignments) {
      await transaction
        .update(mentoringAssignments)
        .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
        .where(eq(mentoringAssignments.id, assignment.id));
    }
    const [assignment] = await transaction
      .insert(mentoringAssignments)
      .values({
        organizationId: cohort.organizationId,
        mentorUserId,
        studentUserId,
        cohortId,
        enrollmentId: membership.enrollmentId,
        assignedByUserId: actorUserId,
        status: "active",
      })
      .returning();
    if (!assignment) throw new Error("MENTOR_ASSIGNMENT_CREATE_FAILED");
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId: cohort.organizationId,
      eventType: "mentoring.cohort_direct_assigned",
      subjectType: "mentoring_assignment",
      subjectId: assignment.id,
      metadata: {
        cohortId,
        studentUserId,
        mentorUserId,
        replacedAssignmentIds: activeAssignments.map(({ id }) => id),
      },
    });
    return assignment;
  });
}

export async function assignDirectMentor(
  organizationId: string,
  studentUserId: string,
  mentorUserId: string,
  actorUserId: string,
  database: Database = db,
): Promise<DirectMentorAssignment> {
  await requirePermission(actorUserId, organizationId, "mentoring:manage", database);
  if (studentUserId === mentorUserId) throw new Error("MENTOR_STUDENT_SAME_USER");
  await requireOrganizationUser(organizationId, studentUserId, "student", database);
  await requireOrganizationUser(organizationId, mentorUserId, "instructor", database);

  return database.transaction(async (transaction) => {
    const [selfPacedEnrollment] = await transaction
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.userId, studentUserId),
          eq(enrollments.mode, "self_paced"),
          eq(enrollments.status, "active"),
        ),
      )
      .limit(1);
    if (!selfPacedEnrollment) throw new Error("SELF_PACED_ENROLLMENT_REQUIRED");

    const activeSelfPaced = await transaction
      .select()
      .from(mentoringAssignments)
      .where(
        and(
          eq(mentoringAssignments.organizationId, organizationId),
          eq(mentoringAssignments.studentUserId, studentUserId),
          isNull(mentoringAssignments.cohortId),
          eq(mentoringAssignments.status, "active"),
        ),
      );
    const sameMentor = activeSelfPaced.find(({ mentorUserId: current }) => current === mentorUserId);
    if (sameMentor && activeSelfPaced.length === 1) return sameMentor;

    for (const previous of activeSelfPaced) {
      await transaction
        .update(mentoringAssignments)
        .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
        .where(eq(mentoringAssignments.id, previous.id));
    }

    const [assignment] = await transaction
      .insert(mentoringAssignments)
      .values({
        organizationId,
        mentorUserId,
        studentUserId,
        enrollmentId: selfPacedEnrollment.id,
        assignedByUserId: actorUserId,
        status: "active",
      })
      .returning();
    if (!assignment) throw new Error("MENTOR_ASSIGNMENT_CREATE_FAILED");
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: "mentoring.direct_assigned",
      subjectType: "mentoring_assignment",
      subjectId: assignment.id,
      metadata: {
        studentUserId,
        mentorUserId,
        enrollmentId: selfPacedEnrollment.id,
        replacedAssignmentIds: activeSelfPaced.map(({ id }) => id),
      },
    });
    return assignment;
  });
}

export async function reassignDirectMentor(
  organizationId: string,
  assignmentId: string,
  newMentorUserId: string,
  actorUserId: string,
  database: Database = db,
): Promise<{ assignment: DirectMentorAssignment; cohortId: string | null; studentUserId: string }> {
  await requirePermission(actorUserId, organizationId, "mentoring:manage", database);
  const [current] = await database
    .select()
    .from(mentoringAssignments)
    .where(
      and(
        eq(mentoringAssignments.id, assignmentId),
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.status, "active"),
      ),
    )
    .limit(1);
  if (!current) throw new ResourceNotFoundError("Mentoring assignment");

  const actor = await loadAuthorizationContext(actorUserId, organizationId, database);
  if (!isOrgAdmin(actor.organizationRoles) && current.mentorUserId !== actorUserId) {
    throw new Error("MENTOR_ASSIGNMENT_NOT_OWNED");
  }
  if (current.studentUserId === newMentorUserId) throw new Error("MENTOR_STUDENT_SAME_USER");
  await requireOrganizationUser(organizationId, newMentorUserId, "instructor", database);

  if (current.mentorUserId === newMentorUserId) {
    return { assignment: current, cohortId: current.cohortId, studentUserId: current.studentUserId };
  }

  return database.transaction(async (transaction) => {
    const now = new Date();
    const scopeFilter = current.cohortId
      ? eq(mentoringAssignments.cohortId, current.cohortId)
      : isNull(mentoringAssignments.cohortId);

    const activeInScope = await transaction
      .select({ id: mentoringAssignments.id })
      .from(mentoringAssignments)
      .where(
        and(
          eq(mentoringAssignments.organizationId, organizationId),
          eq(mentoringAssignments.studentUserId, current.studentUserId),
          scopeFilter,
          eq(mentoringAssignments.status, "active"),
        ),
      );

    for (const row of activeInScope) {
      await transaction
        .update(mentoringAssignments)
        .set({ status: "ended", endedAt: now, updatedAt: now })
        .where(eq(mentoringAssignments.id, row.id));
    }

    const [created] = await transaction
      .insert(mentoringAssignments)
      .values({
        organizationId,
        mentorUserId: newMentorUserId,
        studentUserId: current.studentUserId,
        cohortId: current.cohortId,
        enrollmentId: current.enrollmentId,
        assignedByUserId: actorUserId,
        status: "active",
      })
      .returning();
    if (!created) throw new Error("MENTOR_ASSIGNMENT_CREATE_FAILED");

    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: "mentoring.direct_reassigned",
      subjectType: "mentoring_assignment",
      subjectId: created.id,
      metadata: {
        previousAssignmentId: current.id,
        previousMentorUserId: current.mentorUserId,
        newMentorUserId,
        studentUserId: current.studentUserId,
        cohortId: current.cohortId,
      },
    });

    return {
      assignment: created,
      cohortId: created.cohortId,
      studentUserId: created.studentUserId,
    };
  });
}

export async function endDirectMentorAssignment(
  organizationId: string,
  assignmentId: string,
  actorUserId: string,
  database: Database = db,
): Promise<{ studentUserId: string; cohortId: string | null }> {
  await requirePermission(actorUserId, organizationId, "mentoring:manage", database);
  const [assignment] = await database
    .select()
    .from(mentoringAssignments)
    .where(
      and(
        eq(mentoringAssignments.id, assignmentId),
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.status, "active"),
      ),
    )
    .limit(1);
  if (!assignment) throw new ResourceNotFoundError("Mentoring assignment");
  const actor = await loadAuthorizationContext(actorUserId, organizationId, database);
  const canManageAny = isOrgAdmin(actor.organizationRoles);
  if (!canManageAny && assignment.mentorUserId !== actorUserId) {
    throw new Error("MENTOR_ASSIGNMENT_NOT_OWNED");
  }

  await database.transaction(async (transaction) => {
    await transaction
      .update(mentoringAssignments)
      .set({
        status: "ended",
        endedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(mentoringAssignments.id, assignmentId));
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: "mentoring.direct_ended",
      subjectType: "mentoring_assignment",
      subjectId: assignmentId,
      metadata: {
        studentUserId: assignment.studentUserId,
        mentorUserId: assignment.mentorUserId,
        cohortId: assignment.cohortId,
      },
    });
  });

  return { studentUserId: assignment.studentUserId, cohortId: assignment.cohortId };
}

export type DirectMentor = {
  id: string;
  name: string;
  email: string;
};

export async function listDirectMentors(
  organizationId: string,
  studentUserId: string,
  database: Database = db,
): Promise<DirectMentor[]> {
  return database
    .select({ id: user.id, name: user.name, email: user.email })
    .from(mentoringAssignments)
    .innerJoin(user, eq(user.id, mentoringAssignments.mentorUserId))
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.studentUserId, studentUserId),
        eq(mentoringAssignments.status, "active"),
        eq(user.isActive, true),
      ),
    );
}

export type DirectMentorStudent = {
  assignmentId: string;
  id: string;
  name: string;
  email: string;
  cohortId: string | null;
  cohortName: string | null;
  assignedAt: Date;
};

export async function listDirectStudentsForMentor(
  organizationId: string,
  mentorUserId: string,
  database: Database = db,
): Promise<DirectMentorStudent[]> {
  return database
    .select({
      assignmentId: mentoringAssignments.id,
      id: user.id,
      name: user.name,
      email: user.email,
      cohortId: mentoringAssignments.cohortId,
      cohortName: cohorts.name,
      assignedAt: mentoringAssignments.assignedAt,
    })
    .from(mentoringAssignments)
    .innerJoin(user, eq(user.id, mentoringAssignments.studentUserId))
    .leftJoin(cohorts, eq(cohorts.id, mentoringAssignments.cohortId))
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.mentorUserId, mentorUserId),
        eq(mentoringAssignments.status, "active"),
        eq(user.isActive, true),
      ),
    );
}

export async function listUnmentoredSelfPacedStudents(
  organizationId: string,
  database: Database = db,
): Promise<UnmentoredSelfPacedStudent[]> {
  const students = await database
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .innerJoin(
      roleAssignments,
      and(
        eq(roleAssignments.userId, user.id),
        eq(roleAssignments.organizationId, organizationId),
        eq(roleAssignments.role, "student"),
      ),
    )
    .innerJoin(
      enrollments,
      and(
        eq(enrollments.userId, user.id),
        eq(enrollments.mode, "self_paced"),
        eq(enrollments.status, "active"),
      ),
    )
    .where(and(eq(user.isActive, true), eq(user.emailVerified, true)));
  if (!students.length) return [];

  const assignments = await database
    .select({ studentUserId: mentoringAssignments.studentUserId })
    .from(mentoringAssignments)
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.status, "active"),
        inArray(
          mentoringAssignments.studentUserId,
          students.map(({ id }) => id),
        ),
      ),
    );
  const mentoredStudentIds = new Set(assignments.map(({ studentUserId }) => studentUserId));
  return students.filter(({ id }) => !mentoredStudentIds.has(id));
}

export async function listMentorWorkloads(
  organizationId: string,
  database: Database = db,
  precomputedAssignments?: MentoringAssignmentRecord[],
): Promise<MentorWorkloadRecord[]> {
  const [mentors, cohortStaff] = await Promise.all([
    database
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
      })
      .from(user)
      .innerJoin(
        roleAssignments,
        and(
          eq(roleAssignments.userId, user.id),
          eq(roleAssignments.organizationId, organizationId),
          eq(roleAssignments.role, "instructor"),
        ),
      )
      .where(and(eq(user.isActive, true), eq(user.emailVerified, true))),
    database
      .select({
        userId: cohortStaffAssignments.userId,
        cohortId: cohortStaffAssignments.cohortId,
      })
      .from(cohortStaffAssignments)
      .innerJoin(cohorts, eq(cohorts.id, cohortStaffAssignments.cohortId))
      .where(and(eq(cohorts.organizationId, organizationId), eq(cohorts.active, true))),
  ]);

  const assignments = precomputedAssignments ?? (await listEnrichedActiveAssignments(organizationId, database));

  const cohortsByMentor = new Map<string, Set<string>>();
  for (const row of cohortStaff) {
    const set = cohortsByMentor.get(row.userId) ?? new Set<string>();
    set.add(row.cohortId);
    cohortsByMentor.set(row.userId, set);
  }

  return mentors
    .map((mentor): MentorWorkloadRecord => {
      const mentorAssignments = assignments.filter((item) => item.mentorId === mentor.id);
      return {
        id: mentor.id,
        name: mentor.name,
        email: mentor.email,
        activeMentees: mentorAssignments.length,
        selfPacedMentees: mentorAssignments.filter((item) => item.mode === "self_paced").length,
        cohortMentees: mentorAssignments.filter((item) => item.mode === "facilitated").length,
        needingAttention: mentorAssignments.filter((item) => item.signals.needsAttention).length,
        pendingReviews: mentorAssignments.reduce(
          (sum, item) => sum + item.signals.pendingReviewCount,
          0,
        ),
        staffedCohorts: cohortsByMentor.get(mentor.id)?.size ?? 0,
      };
    })
    .sort((a, b) => a.activeMentees - b.activeMentees || a.name.localeCompare(b.name, "es-MX"));
}

async function listEnrichedActiveAssignments(
  organizationId: string,
  database: Database,
): Promise<MentoringAssignmentRecord[]> {
  const rows = await database
    .select({
      assignmentId: mentoringAssignments.id,
      studentId: mentoringAssignments.studentUserId,
      mentorId: mentoringAssignments.mentorUserId,
      cohortId: mentoringAssignments.cohortId,
      cohortName: cohorts.name,
      enrollmentId: mentoringAssignments.enrollmentId,
      assignedAt: mentoringAssignments.assignedAt,
    })
    .from(mentoringAssignments)
    .leftJoin(cohorts, eq(cohorts.id, mentoringAssignments.cohortId))
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.status, "active"),
      ),
    )
    .orderBy(desc(mentoringAssignments.assignedAt));

  if (!rows.length) return [];

  const userIds = [
    ...new Set(rows.flatMap((row) => [row.studentId, row.mentorId])),
  ];
  const [accounts, profileRows] = await Promise.all([
    database
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      })
      .from(user)
      .where(inArray(user.id, userIds)),
    database
      .select({ userId: profiles.userId, chosenName: profiles.chosenName })
      .from(profiles)
      .where(inArray(profiles.userId, userIds)),
  ]);

  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  const chosenNameMap = new Map(profileRows.map((profile) => [profile.userId, profile.chosenName]));

  const activeRows = rows.filter((row) => {
    const student = accountMap.get(row.studentId);
    const mentor = accountMap.get(row.mentorId);
    return Boolean(student?.isActive && mentor?.isActive);
  });

  const signalsMap = await computeStudentSignalsMap(
    activeRows.map((row) => ({
      key: row.assignmentId,
      studentId: row.studentId,
      enrollmentId: row.enrollmentId,
    })),
    database,
  );

  return activeRows.map((row): MentoringAssignmentRecord => {
    const student = accountMap.get(row.studentId)!;
    const mentor = accountMap.get(row.mentorId)!;
    const signals = signalsMap.get(row.assignmentId) ?? {
      completedLessons: 0,
      totalLessons: getRequiredLessonIds("es-MX").length,
      percent: 0,
      currentWeekNumber: 1,
      lastActivityAt: null,
      activityStatus: "no_activity",
      pendingReviewCount: 0,
      failedEvaluationCount: 0,
      submittedProjectsCount: 0,
      openFollowUpCount: 0,
      nextFollowUpAt: null,
      overdueFollowUp: false,
      attentionReasons: ["no_activity"],
      needsAttention: true,
    };

    return {
      assignmentId: row.assignmentId,
      studentId: row.studentId,
      studentName: chosenNameMap.get(row.studentId) || student.name,
      studentEmail: student.email,
      mentorId: row.mentorId,
      mentorName: mentor.name,
      mentorEmail: mentor.email,
      cohortId: row.cohortId,
      cohortName: row.cohortName,
      enrollmentId: row.enrollmentId,
      mode: row.cohortId ? "facilitated" : "self_paced",
      assignedAt: row.assignedAt,
      signals,
    };
  });
}

function matchesSearchText(search: string | undefined, fields: readonly (string | null | undefined)[]): boolean {
  const normalized = search?.trim().toLocaleLowerCase("es-MX");
  if (!normalized) return true;
  return fields.some((field) => field?.toLocaleLowerCase("es-MX").includes(normalized));
}

function matchesHealth(signals: MenteeProgressSignals, health: MentoringHealthFilter): boolean {
  if (health === "all") return true;
  if (health === "attention") return signals.needsAttention;
  if (health === "review") return signals.pendingReviewCount > 0;
  return !signals.needsAttention;
}

function sortMenteesByUrgency(a: MentoringAssignmentRecord, b: MentoringAssignmentRecord): number {
  const aScore =
    (a.signals.pendingReviewCount > 0 ? 4 : 0) +
    (a.signals.overdueFollowUp ? 3 : 0) +
    (a.signals.failedEvaluationCount > 0 ? 2 : 0) +
    (a.signals.needsAttention ? 1 : 0);
  const bScore =
    (b.signals.pendingReviewCount > 0 ? 4 : 0) +
    (b.signals.overdueFollowUp ? 3 : 0) +
    (b.signals.failedEvaluationCount > 0 ? 2 : 0) +
    (b.signals.needsAttention ? 1 : 0);
  if (bScore !== aScore) return bScore - aScore;
  return a.studentName.localeCompare(b.studentName, "es-MX");
}

export async function loadMentoringHubData(
  input: {
    organizationId: string;
    actorUserId: string;
    view?: MentoringHubView;
    search?: string;
    health?: MentoringHealthFilter;
    mode?: MentoringModeFilter;
    mentorId?: string;
    page?: number;
    pageSize?: number;
  },
  database: Database = db,
): Promise<MentoringHubData> {
  const actor = await requirePermission(
    input.actorUserId,
    input.organizationId,
    "mentoring:manage",
    database,
  );
  const canManageAll = isOrgAdmin(actor.organizationRoles);
  const isInstructor = actor.organizationRoles.includes("instructor");
  const pageSize = input.pageSize ?? 10;
  const currentPage = input.page ?? 1;
  const health = input.health ?? "all";
  const mode = input.mode ?? "all";

  const [allActiveAssignments, rawUnmentored] = await Promise.all([
    listEnrichedActiveAssignments(input.organizationId, database),
    database
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        enrollmentId: enrollments.id,
        enrolledAt: enrollments.enrolledAt,
      })
      .from(user)
      .innerJoin(
        roleAssignments,
        and(
          eq(roleAssignments.userId, user.id),
          eq(roleAssignments.organizationId, input.organizationId),
          eq(roleAssignments.role, "student"),
        ),
      )
      .innerJoin(
        enrollments,
        and(
          eq(enrollments.userId, user.id),
          eq(enrollments.mode, "self_paced"),
          eq(enrollments.status, "active"),
        ),
      )
      .where(and(eq(user.isActive, true), eq(user.emailVerified, true)))
      .orderBy(desc(enrollments.enrolledAt)),
  ]);

  const workloads = await listMentorWorkloads(input.organizationId, database, allActiveAssignments);
  const instructorIds = new Set(workloads.map((mentor) => mentor.id));
  const mentoredStudentIds = new Set(allActiveAssignments.map((item) => item.studentId));

  const unmentoredCandidates = rawUnmentored.filter(
    (student) => !instructorIds.has(student.id) && !mentoredStudentIds.has(student.id),
  );
  const unmentoredSignals = await computeStudentSignalsMap(
    unmentoredCandidates.map((student) => ({
      key: student.id,
      studentId: student.id,
      enrollmentId: student.enrollmentId,
    })),
    database,
  );

  const unmentoredList: UnmentoredStudentRecord[] = unmentoredCandidates.map((student) => ({
    id: student.id,
    name: student.name,
    email: student.email,
    enrolledAt: student.enrolledAt,
    signals: unmentoredSignals.get(student.id) ?? {
      completedLessons: 0,
      totalLessons: getRequiredLessonIds("es-MX").length,
      percent: 0,
      currentWeekNumber: 1,
      lastActivityAt: null,
      activityStatus: "no_activity",
      pendingReviewCount: 0,
      failedEvaluationCount: 0,
      submittedProjectsCount: 0,
      openFollowUpCount: 0,
      nextFollowUpAt: null,
      overdueFollowUp: false,
      attentionReasons: ["no_activity"],
      needsAttention: true,
    },
  }));

  const myMenteesAll = allActiveAssignments
    .filter((item) => item.mentorId === input.actorUserId)
    .sort(sortMenteesByUrgency);
  const allAssignmentsSorted = [...allActiveAssignments].sort(sortMenteesByUrgency);

  // Pick a sensible default view based on role when no explicit tab is requested.
  const requestedView = input.view;
  let activeView: MentoringHubView;
  if (requestedView === "asignaciones" || requestedView === "carga") {
    activeView = canManageAll ? requestedView : "mis-mentees";
  } else if (requestedView === "mis-mentees" || requestedView === "sin-mentor") {
    activeView = requestedView;
  } else if (canManageAll && myMenteesAll.length === 0) {
    activeView = unmentoredList.length > 0 ? "sin-mentor" : "asignaciones";
  } else {
    activeView = "mis-mentees";
  }

  const filteredMyMentees = myMenteesAll.filter(
    (item) =>
      matchesSearchText(input.search, [item.studentName, item.studentEmail, item.cohortName]) &&
      matchesHealth(item.signals, health) &&
      (mode === "all" || item.mode === mode),
  );

  const filteredUnmentored = unmentoredList.filter((student) =>
    matchesSearchText(input.search, [student.name, student.email]),
  );

  const filteredAllAssignments = allAssignmentsSorted.filter(
    (item) =>
      matchesSearchText(input.search, [
        item.studentName,
        item.studentEmail,
        item.mentorName,
        item.cohortName,
      ]) &&
      matchesHealth(item.signals, health) &&
      (mode === "all" || item.mode === mode) &&
      (!input.mentorId || item.mentorId === input.mentorId),
  );

  return {
    canManageAll,
    isInstructor,
    activeView,
    kpis: {
      myMenteesCount: myMenteesAll.length,
      mySelfPacedCount: myMenteesAll.filter((item) => item.mode === "self_paced").length,
      myCohortCount: myMenteesAll.filter((item) => item.mode === "facilitated").length,
      myActiveCount: myMenteesAll.filter((item) => item.signals.activityStatus === "active").length,
      myAttentionCount: myMenteesAll.filter((item) => item.signals.needsAttention).length,
      myPendingReviewCount: myMenteesAll.reduce(
        (sum, item) => sum + item.signals.pendingReviewCount,
        0,
      ),
      allAssignmentsCount: allActiveAssignments.length,
      allSelfPacedCount: allActiveAssignments.filter((item) => item.mode === "self_paced").length,
      allCohortCount: allActiveAssignments.filter((item) => item.mode === "facilitated").length,
      allActiveCount: allActiveAssignments.filter((item) => item.signals.activityStatus === "active").length,
      allAttentionCount: allActiveAssignments.filter((item) => item.signals.needsAttention).length,
      allPendingReviewCount: allActiveAssignments.reduce(
        (sum, item) => sum + item.signals.pendingReviewCount,
        0,
      ),
      unmentoredCount: unmentoredList.length,
      availableMentorsCount: workloads.length,
    },
    myMentees: paginate(
      filteredMyMentees,
      activeView === "mis-mentees" ? currentPage : 1,
      pageSize,
    ),
    unmentored: paginate(
      filteredUnmentored,
      activeView === "sin-mentor" ? currentPage : 1,
      pageSize,
    ),
    allAssignments: paginate(
      filteredAllAssignments,
      activeView === "asignaciones" ? currentPage : 1,
      pageSize,
    ),
    workloads,
  };
}

export async function getMenteeDetail(
  actorUserId: string,
  organizationId: string,
  studentUserId: string,
  database: Database = db,
): Promise<MenteeDetail> {
  const { admin } = await assertMenteeAccess(actorUserId, organizationId, studentUserId, database);

  const [studentRow] = await database
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      chosenName: profiles.chosenName,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(and(eq(user.id, studentUserId), eq(user.isActive, true)))
    .limit(1);
  if (!studentRow) throw new ResourceNotFoundError("Student");

  const [assignmentRows, enrollmentRows, noteRows, workloads] = await Promise.all([
    database
      .select({
        id: mentoringAssignments.id,
        mentorId: mentoringAssignments.mentorUserId,
        mentorName: user.name,
        mentorEmail: user.email,
        cohortId: mentoringAssignments.cohortId,
        cohortName: cohorts.name,
        enrollmentId: mentoringAssignments.enrollmentId,
        assignedAt: mentoringAssignments.assignedAt,
      })
      .from(mentoringAssignments)
      .innerJoin(user, eq(user.id, mentoringAssignments.mentorUserId))
      .leftJoin(cohorts, eq(cohorts.id, mentoringAssignments.cohortId))
      .where(
        and(
          eq(mentoringAssignments.organizationId, organizationId),
          eq(mentoringAssignments.studentUserId, studentUserId),
          eq(mentoringAssignments.status, "active"),
        ),
      )
      .orderBy(desc(mentoringAssignments.assignedAt)),
    database
      .select({
        id: enrollments.id,
        mode: enrollments.mode,
        status: enrollments.status,
        cohortId: enrollments.cohortId,
        enrolledAt: enrollments.enrolledAt,
      })
      .from(enrollments)
      .where(eq(enrollments.userId, studentUserId))
      .orderBy(desc(enrollments.enrolledAt)),
    database
      .select({
        id: interventionNotes.id,
        cohortId: interventionNotes.cohortId,
        studentUserId: interventionNotes.studentUserId,
        authorUserId: interventionNotes.authorUserId,
        authorName: user.name,
        note: interventionNotes.note,
        followUpAt: interventionNotes.followUpAt,
        resolvedAt: interventionNotes.resolvedAt,
        createdAt: interventionNotes.createdAt,
      })
      .from(interventionNotes)
      .innerJoin(user, eq(user.id, interventionNotes.authorUserId))
      .where(eq(interventionNotes.studentUserId, studentUserId))
      .orderBy(desc(interventionNotes.createdAt)),
    listMentorWorkloads(organizationId, database),
  ]);

  const activeAssignment =
    assignmentRows.find((row) => row.mentorId === actorUserId) ?? assignmentRows[0] ?? null;
  const primaryEnrollment =
    enrollmentRows.find((row) => row.id === activeAssignment?.enrollmentId) ??
    enrollmentRows.find((row) => row.status === "active") ??
    enrollmentRows[0] ??
    null;

  const enrollmentIds = enrollmentRows.map((row) => row.id);
  const [lessons, attemptRows, signalsMap] = await Promise.all([
    primaryEnrollment
      ? database
          .select()
          .from(lessonProgress)
          .where(eq(lessonProgress.enrollmentId, primaryEnrollment.id))
      : Promise.resolve([]),
    enrollmentIds.length
      ? database
          .select()
          .from(submissions)
          .where(inArray(submissions.enrollmentId, enrollmentIds))
          .orderBy(desc(submissions.submittedAt))
      : Promise.resolve([]),
    computeStudentSignalsMap(
      [{ key: studentUserId, studentId: studentUserId, enrollmentId: primaryEnrollment?.id }],
      database,
    ),
  ]);

  const submissionIds = attemptRows.map(({ id }) => id);
  const runRows = submissionIds.length
    ? await database
        .select()
        .from(evaluationRuns)
        .where(inArray(evaluationRuns.submissionId, submissionIds))
        .orderBy(desc(evaluationRuns.createdAt))
    : [];
  const runIds = runRows.map(({ id }) => id);
  const evidenceRows = runIds.length
    ? await database
        .select()
        .from(evaluationResults)
        .where(inArray(evaluationResults.evaluationRunId, runIds))
    : [];

  const latestRunBySubmission = latestBy(
    runRows,
    ({ submissionId }) => submissionId,
    ({ createdAt }) => createdAt,
  );

  const reviewable: MenteeReviewableSubmission[] = attemptRows.flatMap((submission) => {
    const run = latestRunBySubmission.get(submission.id);
    if (!run) return [];
    return [
      {
        submissionId: submission.id,
        evaluationRunId: run.id,
        projectId: submission.projectId,
        attempt: submission.attempt,
        submissionStatus: submission.status,
        evaluationStatus: run.status,
        repositoryUrl: submission.repositoryUrl,
        deploymentUrl: submission.deploymentUrl,
        submittedAt: submission.submittedAt,
        evidence: evidenceRows
          .filter(({ evaluationRunId }) => evaluationRunId === run.id)
          .map((item) => ({
            criterionId: item.criterionId,
            passed: item.passed,
            message:
              typeof item.evidence.message === "string" ? item.evidence.message : item.criterionId,
          })),
      },
    ];
  });

  const nowMs = Date.now();
  const notes: MenteeNoteRecord[] = noteRows.map((row) => {
    const decoded = decodeNote(row.note);
    return {
      id: row.id,
      cohortId: row.cohortId,
      studentUserId: row.studentUserId,
      authorUserId: row.authorUserId,
      authorName: row.authorName,
      category: decoded.category,
      note: decoded.text,
      followUpAt: row.followUpAt,
      overdue: Boolean(!row.resolvedAt && row.followUpAt && row.followUpAt.getTime() <= nowMs),
      resolvedAt: row.resolvedAt,
      createdAt: row.createdAt,
    };
  });

  const events: MenteeTimelineEvent[] = [
    ...lessons.map((row) => ({
      id: row.id,
      type: "lesson" as const,
      occurredAt: row.updatedAt,
      title: row.lessonId,
      detail: `Estado: ${row.state}`,
    })),
    ...attemptRows.map((row) => ({
      id: row.id,
      type: "submission" as const,
      occurredAt: row.submittedAt,
      title: `${row.projectId} · intento ${row.attempt}`,
      detail: `Entrega: ${row.status}`,
    })),
    ...runRows.map((row) => ({
      id: row.id,
      type: "evaluation" as const,
      occurredAt: row.updatedAt,
      title: "Evaluación de proyecto",
      detail: `Estado: ${row.status}`,
    })),
    ...notes.map((row) => ({
      id: row.id,
      type: "intervention" as const,
      occurredAt: row.createdAt,
      title: `Nota de ${row.authorName}`,
      detail: row.note,
    })),
  ].sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime());

  const signals = signalsMap.get(studentUserId) ?? {
    completedLessons: 0,
    totalLessons: getRequiredLessonIds("es-MX").length,
    percent: 0,
    currentWeekNumber: 1,
    lastActivityAt: null,
    activityStatus: "no_activity",
    pendingReviewCount: 0,
    failedEvaluationCount: 0,
    submittedProjectsCount: 0,
    openFollowUpCount: 0,
    nextFollowUpAt: null,
    overdueFollowUp: false,
    attentionReasons: ["no_activity"],
    needsAttention: true,
  };

  return {
    student: {
      id: studentRow.id,
      name: studentRow.chosenName || studentRow.name,
      email: studentRow.email,
      enrolledAt: primaryEnrollment?.enrolledAt ?? null,
    },
    assignment: activeAssignment
      ? {
          id: activeAssignment.id,
          mentorId: activeAssignment.mentorId,
          mentorName: activeAssignment.mentorName,
          mentorEmail: activeAssignment.mentorEmail,
          cohortId: activeAssignment.cohortId,
          cohortName: activeAssignment.cohortName,
          mode: activeAssignment.cohortId ? "facilitated" : "self_paced",
          assignedAt: activeAssignment.assignedAt,
        }
      : null,
    canManageAll: admin,
    canReassignOrEnd: Boolean(activeAssignment && (admin || activeAssignment.mentorId === actorUserId)),
    signals,
    reviewable,
    notes,
    events,
    availableMentors: workloads,
  };
}

export async function addMenteeFollowUpNote(
  actorUserId: string,
  organizationId: string,
  input: {
    studentUserId: string;
    category: InterventionCategory;
    note: string;
    followUpAt?: Date | null;
  },
  database: Database = db,
): Promise<MenteeNoteRecord> {
  await assertMenteeAccess(actorUserId, organizationId, input.studentUserId, database);
  const noteText = input.note.trim();
  if (noteText.length < 3 || noteText.length > 2_000) {
    throw new Error("MENTORING_NOTE_INVALID");
  }

  const [assignment, author] = await Promise.all([
    database
      .select({ cohortId: mentoringAssignments.cohortId })
      .from(mentoringAssignments)
      .where(
        and(
          eq(mentoringAssignments.organizationId, organizationId),
          eq(mentoringAssignments.studentUserId, input.studentUserId),
          eq(mentoringAssignments.status, "active"),
        ),
      )
      .orderBy(desc(mentoringAssignments.assignedAt))
      .limit(1)
      .then((rows) => rows[0]),
    database
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, actorUserId))
      .limit(1)
      .then((rows) => rows[0]),
  ]);

  const id = crypto.randomUUID();
  const now = new Date();
  await database.transaction(async (transaction) => {
    await transaction.insert(interventionNotes).values({
      id,
      cohortId: assignment?.cohortId ?? null,
      studentUserId: input.studentUserId,
      authorUserId: actorUserId,
      note: `[${input.category}] ${noteText}`,
      followUpAt: input.followUpAt ?? null,
      createdAt: now,
      updatedAt: now,
    });
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: "mentoring.note_added",
      subjectType: "intervention_note",
      subjectId: id,
      metadata: {
        studentUserId: input.studentUserId,
        cohortId: assignment?.cohortId ?? null,
        category: input.category,
        hasFollowUp: Boolean(input.followUpAt),
      },
    });
  });

  return {
    id,
    cohortId: assignment?.cohortId ?? null,
    studentUserId: input.studentUserId,
    authorUserId: actorUserId,
    authorName: author?.name ?? "Equipo",
    category: input.category,
    note: noteText,
    followUpAt: input.followUpAt ?? null,
    overdue: Boolean(input.followUpAt && input.followUpAt.getTime() <= now.getTime()),
    resolvedAt: null,
    createdAt: now,
  };
}

export async function toggleMenteeFollowUpNoteResolution(
  actorUserId: string,
  organizationId: string,
  noteId: string,
  resolved: boolean,
  database: Database = db,
): Promise<{ studentUserId: string; cohortId: string | null }> {
  const [note] = await database
    .select({
      id: interventionNotes.id,
      studentUserId: interventionNotes.studentUserId,
      cohortId: interventionNotes.cohortId,
    })
    .from(interventionNotes)
    .where(eq(interventionNotes.id, noteId))
    .limit(1);
  if (!note) throw new ResourceNotFoundError("Nota de seguimiento");

  await assertMenteeAccess(actorUserId, organizationId, note.studentUserId, database);

  const now = new Date();
  await database.transaction(async (transaction) => {
    await transaction
      .update(interventionNotes)
      .set({ resolvedAt: resolved ? now : null, updatedAt: now })
      .where(eq(interventionNotes.id, noteId));
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: resolved ? "mentoring.note_resolved" : "mentoring.note_reopened",
      subjectType: "intervention_note",
      subjectId: noteId,
      metadata: { studentUserId: note.studentUserId },
    });
  });

  return { studentUserId: note.studentUserId, cohortId: note.cohortId };
}

export async function reviewMenteeSubmission(
  actorUserId: string,
  organizationId: string,
  input: {
    studentUserId: string;
    evaluationRunId: string;
    outcome: "passed" | "failed";
    reason: string;
  },
  database: Database = db,
): Promise<{ cohortId: string | null }> {
  await assertMenteeAccess(actorUserId, organizationId, input.studentUserId, database);
  await requirePermission(actorUserId, organizationId, "submission:evaluate", database);

  const reason = input.reason.trim();
  if (reason.length < 10 || reason.length > 1_000) throw new Error("REVIEW_REASON_INVALID");

  const [target] = await database
    .select({
      runId: evaluationRuns.id,
      previousStatus: evaluationRuns.status,
      submissionId: submissions.id,
      enrollmentId: enrollments.id,
      cohortId: enrollments.cohortId,
      contentVersion: submissions.projectVersion,
    })
    .from(evaluationRuns)
    .innerJoin(submissions, eq(submissions.id, evaluationRuns.submissionId))
    .innerJoin(enrollments, eq(enrollments.id, submissions.enrollmentId))
    .where(
      and(
        eq(evaluationRuns.id, input.evaluationRunId),
        eq(enrollments.userId, input.studentUserId),
      ),
    )
    .limit(1);
  if (!target) throw new ResourceNotFoundError("Evaluación");

  await database.transaction(async (transaction) => {
    const now = new Date();
    await transaction.insert(evaluationOverrides).values({
      evaluationRunId: target.runId,
      reviewerUserId: actorUserId,
      status: input.outcome,
      reason,
    });
    await transaction
      .update(evaluationRuns)
      .set({
        status: input.outcome,
        finishedAt: now,
        updatedAt: now,
      })
      .where(eq(evaluationRuns.id, target.runId));
    await transaction
      .update(submissions)
      .set({
        status: input.outcome === "passed" ? "passed" : "needs_revision",
        updatedAt: now,
      })
      .where(eq(submissions.id, target.submissionId));
    await recordAuditEvent(transaction, {
      actorUserId,
      organizationId,
      eventType: "evaluation.mentor_override",
      subjectType: "evaluation_run",
      subjectId: target.runId,
      metadata: {
        studentUserId: input.studentUserId,
        from: target.previousStatus,
        to: input.outcome,
      },
    });
  });

  if (input.outcome === "passed") {
    await syncStudentCompletion(
      {
        userId: input.studentUserId,
        enrollmentId: target.enrollmentId,
        contentVersion: target.contentVersion,
      },
      database,
    );
  }

  return { cohortId: target.cohortId };
}

export async function getUserMentoringSummary(
  organizationId: string,
  targetUserId: string,
  database: Database = db,
): Promise<UserMentoringSummary> {
  const rows = await database
    .select({
      assignmentId: mentoringAssignments.id,
      mentorId: mentoringAssignments.mentorUserId,
      studentId: mentoringAssignments.studentUserId,
      cohortId: mentoringAssignments.cohortId,
      cohortName: cohorts.name,
      assignedAt: mentoringAssignments.assignedAt,
    })
    .from(mentoringAssignments)
    .leftJoin(cohorts, eq(cohorts.id, mentoringAssignments.cohortId))
    .where(
      and(
        eq(mentoringAssignments.organizationId, organizationId),
        eq(mentoringAssignments.status, "active"),
        or(
          eq(mentoringAssignments.studentUserId, targetUserId),
          eq(mentoringAssignments.mentorUserId, targetUserId),
        ),
      ),
    )
    .orderBy(desc(mentoringAssignments.assignedAt));

  if (!rows.length) {
    return { activeMentors: [], activeMentees: [] };
  }

  const relatedUserIds = [
    ...new Set(rows.flatMap((row) => [row.mentorId, row.studentId])),
  ];
  const accounts = await database
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      isActive: user.isActive,
    })
    .from(user)
    .where(inArray(user.id, relatedUserIds));
  const accountMap = new Map(accounts.map((account) => [account.id, account]));

  const activeMentors: UserMentoringSummary["activeMentors"] = [];
  const activeMentees: UserMentoringSummary["activeMentees"] = [];

  for (const row of rows) {
    if (row.studentId === targetUserId) {
      const mentor = accountMap.get(row.mentorId);
      if (mentor?.isActive) {
        activeMentors.push({
          assignmentId: row.assignmentId,
          mentorId: row.mentorId,
          mentorName: mentor.name,
          mentorEmail: mentor.email,
          cohortId: row.cohortId,
          cohortName: row.cohortName,
          assignedAt: row.assignedAt,
        });
      }
    }
    if (row.mentorId === targetUserId) {
      const student = accountMap.get(row.studentId);
      if (student?.isActive) {
        activeMentees.push({
          assignmentId: row.assignmentId,
          studentId: row.studentId,
          studentName: student.name,
          studentEmail: student.email,
          cohortId: row.cohortId,
          cohortName: row.cohortName,
          assignedAt: row.assignedAt,
        });
      }
    }
  }

  return { activeMentors, activeMentees };
}
