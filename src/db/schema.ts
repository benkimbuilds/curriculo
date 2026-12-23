import { sql } from "drizzle-orm";
import {
  boolean,
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { SkillResults } from "../modules/skills/types";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

export const platformRoleEnum = pgEnum("platform_role", [
  "student",
  "instructor",
  "staff",
  "administrator",
  "curriculum_editor",
  "developer_administrator",
  "partner_developer",
]);
export const partnerStatusEnum = pgEnum("partner_status", [
  "draft",
  "pending_review",
  "approved",
  "revoked",
]);
export const partnerEmbedModeEnum = pgEnum("partner_embed_mode", ["iframe", "agent_template"]);
export const partnerMemberRoleEnum = pgEnum("partner_member_role", ["owner", "editor"]);
export const partnerGrantStatusEnum = pgEnum("partner_grant_status", [
  "active",
  "revoked",
  "expired",
]);
export const enrollmentModeEnum = pgEnum("enrollment_mode", ["self_paced", "facilitated"]);
export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "active",
  "completed",
  "paused",
  "withdrawn",
]);
export const cohortMembershipStatusEnum = pgEnum("cohort_membership_status", [
  "invited",
  "active",
  "completed",
  "withdrawn",
]);
export const cohortInvitationStatusEnum = pgEnum("cohort_invitation_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);
export const mentoringAssignmentStatusEnum = pgEnum("mentoring_assignment_status", ["active", "ended"]);
export const progressStateEnum = pgEnum("progress_state", [
  "not_started",
  "viewed",
  "attempted",
  "submitted",
  "passed",
  "needs_revision",
  "completed",
]);
export const submissionStatusEnum = pgEnum("submission_status", [
  "draft",
  "submitted",
  "evaluating",
  "passed",
  "needs_revision",
  "withdrawn",
]);
export const evaluationStatusEnum = pgEnum("evaluation_status", [
  "queued",
  "running",
  "passed",
  "failed",
  "needs_review",
  "error",
]);
export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "reviewing",
  "resolved",
  "dismissed",
]);
export const mailStatusEnum = pgEnum("mail_status", [
  "pending",
  "processing",
  "sent",
  "failed",
]);
export const eventProposalKindEnum = pgEnum("event_proposal_kind", ["puntada", "trama", "telar"]);
export const eventProposalStatusEnum = pgEnum("event_proposal_status", [
  "submitted",
  "changes_requested",
  "approved",
  "rejected",
  "cancelled",
]);
export const skillDiagnosticPhaseEnum = pgEnum("skill_diagnostic_phase", ["baseline", "final"]);
export const skillDiagnosticStatusEnum = pgEnum("skill_diagnostic_status", [
  "in_progress",
  "completed",
]);

// Better Auth core schema. Export names intentionally match Better Auth model names.
export const user = pgTable(
  "user",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    image: text("image"),
    ...timestamps,
  },
  (table) => [uniqueIndex("user_email_unique").on(sql`lower(${table.email})`)],
);

export const session = pgTable(
  "session",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId), index("session_expiry_idx").on(table.expiresAt)],
);

export const account = pgTable(
  "account",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    issuer: text("issuer").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    unique("account_issuer_account_unique").on(table.issuer, table.accountId),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  chosenName: varchar("chosen_name", { length: 120 }),
  bio: text("bio"),
  githubUsername: varchar("github_username", { length: 80 }),
  linkedinUrl: varchar("linkedin_url", { length: 200 }),
  xHandle: varchar("x_handle", { length: 80 }),
  instagramHandle: varchar("instagram_handle", { length: 80 }),
  showSocialLinks: boolean("show_social_links").default(false).notNull(),
  locale: varchar("locale", { length: 10 }).default("es-MX").notNull(),
  isMinor: boolean("is_minor").default(false).notNull(),
  profileVisible: boolean("profile_visible").default(false).notNull(),
  ...timestamps,
});

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  ...timestamps,
});

export const programs = pgTable("programs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 100 }).notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  active: boolean("active").default(true).notNull(),
  ...timestamps,
}, (table) => [unique("program_org_slug_unique").on(table.organizationId, table.slug)]);

export const programVersions = pgTable("program_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  programId: uuid("program_id")
    .notNull()
    .references(() => programs.id, { onDelete: "cascade" }),
  version: varchar("version", { length: 40 }).notNull(),
  contentCommit: varchar("content_commit", { length: 64 }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  isDefault: boolean("is_default").default(false).notNull(),
  ...timestamps,
}, (table) => [unique("program_version_unique").on(table.programId, table.version)]);

export const roleAssignments = pgTable(
  "role_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    role: platformRoleEnum("role").notNull(),
    grantedByUserId: uuid("granted_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("role_assignment_unique").on(table.userId, table.organizationId, table.role),
    index("role_assignment_user_idx").on(table.userId),
  ],
);

export const cohorts = pgTable(
  "cohorts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    programVersionId: uuid("program_version_id")
      .notNull()
      .references(() => programVersions.id, { onDelete: "restrict" }),
    slug: varchar("slug", { length: 100 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    timezone: varchar("timezone", { length: 80 }).default("America/Mexico_City").notNull(),
    capacity: integer("capacity").default(100).notNull(),
    active: boolean("active").default(true).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedByUserId: uuid("archived_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    unique("cohort_org_slug_unique").on(table.organizationId, table.slug),
    check("cohort_dates_valid", sql`${table.endsAt} > ${table.startsAt}`),
    check("cohort_capacity_valid", sql`${table.capacity} > 0`),
  ],
);

export const cohortSchedules = pgTable(
  "cohort_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    weekId: varchar("week_id", { length: 100 }).notNull(),
    opensAt: timestamp("opens_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [unique("cohort_week_schedule_unique").on(table.cohortId, table.weekId)],
);

export const announcements = pgTable("announcements", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
  authorUserId: uuid("author_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  title: varchar("title", { length: 180 }).notNull(),
  body: text("body").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  ...timestamps,
});

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    programVersionId: uuid("program_version_id")
      .notNull()
      .references(() => programVersions.id, { onDelete: "restrict" }),
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "restrict" }),
    mode: enrollmentModeEnum("mode").default("self_paced").notNull(),
    status: enrollmentStatusEnum("status").default("active").notNull(),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("enrollment_self_paced_unique")
      .on(table.userId, table.programVersionId)
      .where(sql`${table.mode} = 'self_paced'`),
    uniqueIndex("enrollment_facilitated_unique")
      .on(table.userId, table.cohortId)
      .where(sql`${table.mode} = 'facilitated'`),
    check(
      "enrollment_mode_cohort_valid",
      sql`(${table.mode} = 'self_paced' and ${table.cohortId} is null) or (${table.mode} = 'facilitated' and ${table.cohortId} is not null)`,
    ),
  ],
);

export const cohortMemberships = pgTable(
  "cohort_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    status: cohortMembershipStatusEnum("status").default("active").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
    ...timestamps,
  },
  (table) => [
    unique("cohort_member_unique").on(table.cohortId, table.userId),
    unique("cohort_enrollment_unique").on(table.cohortId, table.enrollmentId),
  ],
);

export const mentoringAssignments = pgTable(
  "mentoring_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    mentorUserId: uuid("mentor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
    enrollmentId: uuid("enrollment_id").references(() => enrollments.id, { onDelete: "cascade" }),
    status: mentoringAssignmentStatusEnum("status").default("active").notNull(),
    assignedByUserId: uuid("assigned_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("mentoring_self_paced_active_unique")
      .on(table.mentorUserId, table.studentUserId)
      .where(sql`${table.cohortId} is null and ${table.status} = 'active'`),
    uniqueIndex("mentoring_cohort_active_unique")
      .on(table.cohortId, table.mentorUserId, table.studentUserId)
      .where(sql`${table.cohortId} is not null and ${table.status} = 'active'`),
    index("mentoring_student_idx").on(table.studentUserId, table.status),
    index("mentoring_mentor_idx").on(table.mentorUserId, table.status),
    check("mentoring_different_users", sql`${table.mentorUserId} <> ${table.studentUserId}`),
  ],
);

export const cohortStaffAssignments = pgTable(
  "cohort_staff_assignments",
  {
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: platformRoleEnum("role").notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.cohortId, table.userId, table.role] }),
    check("cohort_staff_role_valid", sql`${table.role} <> 'student'`),
  ],
);

export const cohortInvitations = pgTable(
  "cohort_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    status: cohortInvitationStatusEnum("status").default("pending").notNull(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    acceptedByUserId: uuid("accepted_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("cohort_invitation_pending_unique")
      .on(table.cohortId, sql`lower(${table.email})`)
      .where(sql`${table.status} = 'pending'`),
    index("cohort_invitation_email_idx").on(table.email),
    index("cohort_invitation_expiry_idx").on(table.status, table.expiresAt),
  ],
);

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    lessonId: varchar("lesson_id", { length: 140 }).notNull(),
    contentVersion: varchar("content_version", { length: 64 }).notNull(),
    state: progressStateEnum("state").default("not_started").notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    resumePosition: integer("resume_position").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    unique("lesson_progress_version_unique").on(table.enrollmentId, table.lessonId, table.contentVersion),
    index("lesson_progress_enrollment_idx").on(table.enrollmentId),
  ],
);

export const weekProgress = pgTable(
  "week_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    weekId: varchar("week_id", { length: 100 }).notNull(),
    contentVersion: varchar("content_version", { length: 64 }).notNull(),
    state: progressStateEnum("state").default("not_started").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [unique("week_progress_version_unique").on(table.enrollmentId, table.weekId, table.contentVersion)],
);

// One attempt per person, diagnostic and phase. It belongs to the person rather
// than to an enrollment so joining a cohort later keeps the original baseline.
export const skillDiagnostics = pgTable(
  "skill_diagnostics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    diagnosticId: varchar("diagnostic_id", { length: 100 }).notNull(),
    diagnosticVersion: integer("diagnostic_version").notNull(),
    phase: skillDiagnosticPhaseEnum("phase").notNull(),
    status: skillDiagnosticStatusEnum("status").default("in_progress").notNull(),
    answers: jsonb("answers").$type<Record<string, string>>().default({}).notNull(),
    // Scores are frozen at completion so later edits to the question bank
    // never rewrite what a learner was shown.
    results: jsonb("results").$type<SkillResults>(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique("skill_diagnostic_attempt_unique").on(table.userId, table.diagnosticId, table.phase),
    check("skill_diagnostic_version_positive", sql`${table.diagnosticVersion} > 0`),
    check(
      "skill_diagnostic_completion_valid",
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null and ${table.results} is not null)`,
    ),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "restrict" }),
    projectId: varchar("project_id", { length: 140 }).notNull(),
    projectVersion: varchar("project_version", { length: 64 }).notNull(),
    attempt: integer("attempt").notNull(),
    status: submissionStatusEnum("status").default("submitted").notNull(),
    repositoryUrl: text("repository_url").notNull(),
    commitSha: varchar("commit_sha", { length: 64 }).notNull(),
    deploymentUrl: text("deployment_url"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().default({}).notNull(),
    ...timestamps,
  },
  (table) => [
    unique("submission_attempt_unique").on(table.enrollmentId, table.projectId, table.attempt),
    check("submission_attempt_positive", sql`${table.attempt} > 0`),
    check(
      "submission_commit_sha_valid",
      sql`${table.commitSha} ~ '^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$'`,
    ),
  ],
);

export const submissionArtifacts = pgTable("submission_artifacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  submissionId: uuid("submission_id")
    .notNull()
    .references(() => submissions.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 40 }).notNull(),
  url: text("url").notNull(),
  sha256: varchar("sha256", { length: 64 }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const evaluationRuns = pgTable(
  "evaluation_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "restrict" }),
    rubricId: varchar("rubric_id", { length: 140 }).notNull(),
    rubricVersion: varchar("rubric_version", { length: 64 }).notNull(),
    evaluatorVersion: varchar("evaluator_version", { length: 64 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 180 }).notNull().unique(),
    status: evaluationStatusEnum("status").default("queued").notNull(),
    attempt: integer("attempt").default(0).notNull(),
    maxAttempts: integer("max_attempts").default(3).notNull(),
    leaseToken: uuid("lease_token"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    errorCode: varchar("error_code", { length: 80 }),
    errorMessage: text("error_message"),
    ...timestamps,
  },
  (table) => [
    index("evaluation_run_queue_idx").on(table.status, table.createdAt),
    check(
      "evaluation_run_attempts_valid",
      sql`${table.attempt} >= 0 and ${table.maxAttempts} > 0 and ${table.attempt} <= ${table.maxAttempts}`,
    ),
  ],
);

export const evaluationResults = pgTable(
  "evaluation_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evaluationRunId: uuid("evaluation_run_id")
      .notNull()
      .references(() => evaluationRuns.id, { onDelete: "cascade" }),
    criterionId: varchar("criterion_id", { length: 140 }).notNull(),
    passed: boolean("passed"),
    score: integer("score"),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().default({}).notNull(),
    requiresHumanReview: boolean("requires_human_review").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [unique("evaluation_criterion_unique").on(table.evaluationRunId, table.criterionId)],
);

export const evaluationOverrides = pgTable("evaluation_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  evaluationRunId: uuid("evaluation_run_id")
    .notNull()
    .references(() => evaluationRuns.id, { onDelete: "restrict" }),
  reviewerUserId: uuid("reviewer_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  status: evaluationStatusEnum("status").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const peerFeedback = pgTable(
  "peer_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    reviewerUserId: uuid("reviewer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rubricVersion: varchar("rubric_version", { length: 64 }).notNull(),
    responses: jsonb("responses").$type<Record<string, unknown>>().notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    ...timestamps,
  },
  (table) => [unique("peer_feedback_reviewer_unique").on(table.submissionId, table.reviewerUserId)],
);

export const galleryStars = pgTable(
  "gallery_stars",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.submissionId, table.userId], name: "gallery_stars_pk" }),
    index("gallery_stars_submission_idx").on(table.submissionId),
  ],
);

export const galleryBookmarks = pgTable(
  "gallery_bookmarks",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.submissionId, table.userId], name: "gallery_bookmarks_pk" }),
    index("gallery_bookmarks_user_idx").on(table.userId, table.createdAt),
    index("gallery_bookmarks_submission_idx").on(table.submissionId),
  ],
);

export const galleryUpdates = pgTable(
  "gallery_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 24 }).default("milestone").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body"),
    ...timestamps,
  },
  (table) => [
    check(
      "gallery_updates_kind",
      sql`${table.kind} in ('launch', 'milestone')`,
    ),
    check(
      "gallery_updates_title_length",
      sql`char_length(btrim(${table.title})) >= 3 and char_length(btrim(${table.title})) <= 160`,
    ),
    check(
      "gallery_updates_body_length",
      sql`${table.body} is null or char_length(btrim(${table.body})) <= 1000`,
    ),
    index("gallery_updates_submission_idx").on(table.submissionId, table.createdAt),
  ],
);

export const galleryComments = pgTable(
  "gallery_comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    updateId: uuid("update_id").references(() => galleryUpdates.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    moderationStatus: varchar("moderation_status", { length: 20 }).default("visible").notNull(),
    ...timestamps,
  },
  (table) => [
    check(
      "gallery_comments_body_length",
      sql`char_length(btrim(${table.body})) >= 2 and char_length(btrim(${table.body})) <= 600`,
    ),
    check(
      "gallery_comments_moderation_status",
      sql`${table.moderationStatus} in ('visible', 'hidden', 'removed')`,
    ),
    index("gallery_comments_submission_idx").on(
      table.submissionId,
      table.moderationStatus,
      table.createdAt,
    ),
    index("gallery_comments_update_idx").on(
      table.updateId,
      table.moderationStatus,
      table.createdAt,
    ),
  ],
);

export const galleryCommentLikes = pgTable(
  "gallery_comment_likes",
  {
    commentId: uuid("comment_id")
      .notNull()
      .references(() => galleryComments.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.commentId, table.userId], name: "gallery_comment_likes_pk" }),
    index("gallery_comment_likes_comment_idx").on(table.commentId),
  ],
);

export const galleryUpdateLikes = pgTable(
  "gallery_update_likes",
  {
    updateId: uuid("update_id")
      .notNull()
      .references(() => galleryUpdates.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.updateId, table.userId], name: "gallery_update_likes_pk" }),
    index("gallery_update_likes_update_idx").on(table.updateId),
  ],
);

export const contentReports = pgTable("content_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  reporterUserId: uuid("reporter_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  targetType: varchar("target_type", { length: 40 }).notNull(),
  targetId: varchar("target_id", { length: 140 }).notNull(),
  reasonCode: varchar("reason_code", { length: 60 }).notNull(),
  details: text("details"),
  status: reportStatusEnum("status").default("open").notNull(),
  assignedToUserId: uuid("assigned_to_user_id").references(() => user.id, { onDelete: "set null" }),
  resolution: text("resolution"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  ...timestamps,
});

export const moderationActions = pgTable("moderation_actions", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportId: uuid("report_id").references(() => contentReports.id, { onDelete: "set null" }),
  actorUserId: uuid("actor_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 60 }).notNull(),
  targetType: varchar("target_type", { length: 40 }).notNull(),
  targetId: varchar("target_id", { length: 140 }).notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const interventionNotes = pgTable(
  "intervention_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    note: text("note").notNull(),
    followUpAt: timestamp("follow_up_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index("intervention_notes_student_idx").on(table.studentUserId, table.createdAt)],
);

export const featureFlags = pgTable("feature_flags", {
  key: varchar("key", { length: 100 }).primaryKey(),
  enabled: boolean("enabled").default(false).notNull(),
  description: text("description"),
  updatedByUserId: uuid("updated_by_user_id").references(() => user.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const partners = pgTable(
  "partners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    iconUrl: text("icon_url"),
    embedMode: partnerEmbedModeEnum("embed_mode").default("iframe").notNull(),
    iframeUrl: text("iframe_url"),
    agentTemplateKey: varchar("agent_template_key", { length: 80 }),
    allowedOrigins: jsonb("allowed_origins").$type<string[]>().default([]).notNull(),
    status: partnerStatusEnum("status").default("draft").notNull(),
    sandboxEnabled: boolean("sandbox_enabled").default(true).notNull(),
    createdByUserId: uuid("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique("partner_org_slug_unique").on(table.organizationId, table.slug),
    index("partner_status_idx").on(table.organizationId, table.status),
  ],
);

export const partnerMembers = pgTable(
  "partner_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: partnerMemberRoleEnum("role").default("owner").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("partner_member_unique").on(table.partnerId, table.userId),
    index("partner_member_user_idx").on(table.userId),
  ],
);

export const partnerConsentGrants = pgTable(
  "partner_consent_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jti: uuid("jti").defaultRandom().notNull().unique(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    scopes: jsonb("scopes").$type<string[]>().default([]).notNull(),
    status: partnerGrantStatusEnum("status").default("active").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("partner_grant_lookup_idx").on(table.jti, table.status),
    index("partner_grant_user_idx").on(table.userId, table.partnerId),
  ],
);

export const partnerConsentPreferences = pgTable(
  "partner_consent_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    scopes: jsonb("scopes").$type<string[]>().default([]).notNull(),
    ...timestamps,
  },
  (table) => [unique("partner_consent_pref_unique").on(table.partnerId, table.userId)],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    eventType: varchar("event_type", { length: 100 }).notNull(),
    subjectType: varchar("subject_type", { length: 80 }).notNull(),
    subjectId: varchar("subject_id", { length: 140 }),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    requestId: varchar("request_id", { length: 100 }),
    ipAddress: varchar("ip_address", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("audit_event_subject_idx").on(table.subjectType, table.subjectId), index("audit_event_created_idx").on(table.createdAt)],
);

export const mailOutbox = pgTable(
  "mail_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kind: varchar("kind", { length: 60 }).notNull(),
    recipient: text("recipient").notNull(),
    subject: text("subject").notNull(),
    textBody: text("text_body").notNull(),
    htmlBody: text("html_body"),
    status: mailStatusEnum("status").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    availableAt: timestamp("available_at", { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    lastError: text("last_error"),
    ...timestamps,
  },
  (table) => [index("mail_outbox_pending_idx").on(table.status, table.availableAt)],
);

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).default("America/Mexico_City").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...timestamps,
  },
  (table) => [unique("branches_org_slug_unique").on(table.organizationId, table.slug)],
);

export const dailyAttendanceQr = pgTable(
  "daily_attendance_qr",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    attendanceDate: varchar("attendance_date", { length: 10 }).notNull(),
    token: varchar("token", { length: 64 }).notNull().unique(),
    createdByUserId: uuid("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("daily_attendance_qr_branch_date_unique").on(table.branchId, table.attendanceDate),
  ],
);

export const attendanceCheckIns = pgTable(
  "attendance_check_ins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    attendanceDate: varchar("attendance_date", { length: 10 }).notNull(),
    qrId: uuid("qr_id")
      .notNull()
      .references(() => dailyAttendanceQr.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("attendance_check_ins_branch_date_user_unique").on(
      table.branchId,
      table.attendanceDate,
      table.userId,
    ),
    index("attendance_check_ins_branch_date_idx").on(table.branchId, table.attendanceDate),
    index("attendance_check_ins_org_date_idx").on(table.organizationId, table.attendanceDate),
  ],
);

export const eventProposals = pgTable(
  "event_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    proposerUserId: uuid("proposer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: eventProposalKindEnum("kind").notNull(),
    status: eventProposalStatusEnum("status").default("submitted").notNull(),
    title: varchar("title", { length: 140 }).notNull(),
    summary: text("summary").notNull(),
    format: varchar("format", { length: 40 }).notNull(),
    expectedAttendees: integer("expected_attendees").notNull(),
    details: jsonb("details").$type<Record<string, string>>().default({}).notNull(),
    needs: jsonb("needs").$type<string[]>().default([]).notNull(),
    rulesAcceptedAt: timestamp("rules_accepted_at", { withTimezone: true }).notNull(),
    decidedByUserId: uuid("decided_by_user_id").references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).defaultNow().notNull(),
    ...timestamps,
  },
  (table) => [
    index("event_proposals_org_status_idx").on(table.organizationId, table.status, table.lastActivityAt),
    index("event_proposals_proposer_idx").on(table.proposerUserId, table.createdAt),
    check("event_proposals_attendees_positive", sql`${table.expectedAttendees} > 0`),
  ],
);

export const eventProposalDates = pgTable(
  "event_proposal_dates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => eventProposals.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    selected: boolean("selected").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_proposal_dates_proposal_idx").on(table.proposalId, table.position),
    index("event_proposal_dates_starts_idx").on(table.startsAt),
    uniqueIndex("event_proposal_dates_one_selected")
      .on(table.proposalId)
      .where(sql`${table.selected} = true`),
    check("event_proposal_dates_range_valid", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const eventProposalMessages = pgTable(
  "event_proposal_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => eventProposals.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id").references(() => user.id, { onDelete: "set null" }),
    fromStaff: boolean("from_staff").default(false).notNull(),
    kind: varchar("kind", { length: 20 }).default("message").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("event_proposal_messages_proposal_idx").on(table.proposalId, table.createdAt),
    check("event_proposal_messages_kind", sql`${table.kind} in ('message', 'status')`),
    check(
      "event_proposal_messages_body_length",
      sql`char_length(btrim(${table.body})) >= 1 and char_length(${table.body}) <= 2000`,
    ),
  ],
);

export const lessonPins = pgTable(
  "lesson_pins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lessonId: varchar("lesson_id", { length: 120 }).notNull(),
    quote: text("quote").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("lesson_pins_user_lesson_idx").on(table.userId, table.lessonId)],
);

export const schema = {
  user,
  session,
  account,
  verification,
  rateLimit,
  profiles,
  organizations,
  programs,
  programVersions,
  roleAssignments,
  cohorts,
  cohortSchedules,
  announcements,
  enrollments,
  cohortMemberships,
  cohortStaffAssignments,
  mentoringAssignments,
  cohortInvitations,
  lessonProgress,
  weekProgress,
  skillDiagnostics,
  submissions,
  submissionArtifacts,
  evaluationRuns,
  evaluationResults,
  evaluationOverrides,
  peerFeedback,
  galleryStars,
  galleryBookmarks,
  galleryUpdates,
  galleryCommentLikes,
  galleryUpdateLikes,
  galleryComments,
  contentReports,
  moderationActions,
  interventionNotes,
  featureFlags,
  partners,
  partnerMembers,
  partnerConsentGrants,
  partnerConsentPreferences,
  auditEvents,
  mailOutbox,
  branches,
  dailyAttendanceQr,
  attendanceCheckIns,
  eventProposals,
  eventProposalDates,
  eventProposalMessages,
  lessonPins,
};

export type User = typeof user.$inferSelect;
export type Enrollment = typeof enrollments.$inferSelect;
export type Cohort = typeof cohorts.$inferSelect;
