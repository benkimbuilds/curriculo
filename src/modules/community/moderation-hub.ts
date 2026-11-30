import { and, asc, desc, eq, gte, inArray, ne, or } from "drizzle-orm";

import { db, type Database } from "@/db";
import {
  cohorts,
  contentReports,
  enrollments,
  galleryComments,
  moderationActions,
  profiles,
  programs,
  programVersions,
  submissions,
  user,
} from "@/db/schema";
import { AuthorizationDeniedError, ResourceNotFoundError } from "@/shared/errors";

import {
  galleryDisplayFromSnapshot,
  moderationStatusFor,
  requireCommunityContext,
} from "./db-community";
import {
  CommunityDomainError,
  type ModerationStatus,
  type ReportReason,
} from "./types";
import { decideGalleryAccess } from "./visibility";

export type ModerationHubView = "cola" | "moderados" | "historial";
export type ModerationTargetType = "submission" | "comment";
export type ModerationTargetFilter = "all" | ModerationTargetType;
export type ModerationQueueStatusFilter = "all" | "open" | "reviewing";
export type ModerationSeverity = "high" | "medium" | "low";
export type ModerationDecision = "hide" | "remove" | "dismiss";

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  personal_information: "Datos personales",
  harassment: "Acoso",
  hate_or_discrimination: "Odio o discriminación",
  sexual_content: "Contenido sexual",
  copyright: "Derechos de autor",
  other_safety_concern: "Otro riesgo de seguridad",
  spam: "Spam",
};

export const REPORT_REASON_SEVERITY: Record<ReportReason, ModerationSeverity> = {
  personal_information: "high",
  harassment: "high",
  hate_or_discrimination: "high",
  sexual_content: "high",
  copyright: "medium",
  other_safety_concern: "medium",
  spam: "low",
};

export const MODERATION_ACTION_LABELS: Record<string, string> = {
  content_hidden: "Proyecto ocultado",
  content_removed: "Proyecto eliminado",
  content_restored: "Proyecto restaurado",
  comment_hidden: "Comentario ocultado",
  comment_removed: "Comentario eliminado",
  comment_restored: "Comentario restaurado",
  report_claimed: "Tomado en revisión",
  report_dismissed: "Reporte descartado",
};

export interface ModerationQueueRecord {
  id: string;
  targetType: ModerationTargetType;
  targetId: string;
  submissionId: string;
  projectTitle: string;
  commentExcerpt: string | null;
  authorId: string;
  authorName: string;
  authorEmail: string;
  cohortId: string | null;
  cohortName: string | null;
  reporterId: string;
  reporterName: string;
  reason: ReportReason;
  severity: ModerationSeverity;
  details: string | null;
  status: "open" | "reviewing";
  assignedToUserId: string | null;
  assignedToName: string | null;
  createdAt: Date;
  relatedReportCount: number;
}

export interface ModeratedContentRecord {
  targetType: ModerationTargetType;
  targetId: string;
  submissionId: string;
  projectTitle: string;
  commentExcerpt: string | null;
  authorId: string;
  authorName: string;
  cohortName: string | null;
  moderationStatus: Exclude<ModerationStatus, "visible">;
  lastAction: string;
  lastActionReason: string;
  lastActorName: string;
  lastActionAt: Date;
}

export interface ModerationHistoryRecord {
  id: string;
  reportId: string | null;
  action: string;
  targetType: ModerationTargetType;
  targetId: string;
  submissionId: string | null;
  projectTitle: string;
  commentExcerpt: string | null;
  actorName: string;
  reason: string;
  createdAt: Date;
}

export interface ModerationHubKpis {
  openCount: number;
  reviewingCount: number;
  totalPendingCount: number;
  highSeverityCount: number;
  moderatedContentCount: number;
  resolvedLast30DaysCount: number;
}

export interface PaginatedSlice<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ModerationHubData {
  activeView: ModerationHubView;
  isAdmin: boolean;
  kpis: ModerationHubKpis;
  queue: PaginatedSlice<ModerationQueueRecord>;
  moderated: PaginatedSlice<ModeratedContentRecord>;
  history: PaginatedSlice<ModerationHistoryRecord>;
}

interface SubmissionMeta {
  id: string;
  projectTitle: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  cohortId: string | null;
  cohortName: string | null;
}

interface CommentMeta {
  id: string;
  submissionId: string;
  body: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  moderationStatus: ModerationStatus;
  updatedAt: Date;
}

function paginate<T>(items: T[], page: number, pageSize: number): PaginatedSlice<T> {
  const safeSize = Math.max(1, pageSize);
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    totalCount,
    page: safePage,
    pageSize: safeSize,
    totalPages,
  };
}

function isCohortInScope(
  isAdmin: boolean,
  staffedCohortIds: readonly string[],
  cohortId: string | null,
): boolean {
  if (isAdmin) return true;
  return cohortId !== null && staffedCohortIds.includes(cohortId);
}

function severityRank(severity: ModerationSeverity): number {
  if (severity === "high") return 0;
  if (severity === "medium") return 1;
  return 2;
}

async function loadUserNamesMap(
  database: Database,
  userIds: readonly string[],
): Promise<Map<string, { name: string; email: string }>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return new Map();
  const rows = await database
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      chosenName: profiles.chosenName,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(inArray(user.id, uniqueIds));

  return new Map(
    rows.map((row) => [
      row.id,
      { name: row.chosenName?.trim() || row.name, email: row.email },
    ]),
  );
}

async function loadSubmissionMetaMap(
  database: Database,
  organizationId: string,
  submissionIds: readonly string[],
): Promise<Map<string, SubmissionMeta>> {
  const uniqueIds = [...new Set(submissionIds.filter(Boolean))];
  if (!uniqueIds.length) return new Map();

  const rows = await database
    .select({
      id: submissions.id,
      projectId: submissions.projectId,
      snapshot: submissions.snapshot,
      ownerId: enrollments.userId,
      ownerName: user.name,
      ownerChosenName: profiles.chosenName,
      ownerEmail: user.email,
      cohortId: enrollments.cohortId,
      cohortName: cohorts.name,
    })
    .from(submissions)
    .innerJoin(enrollments, eq(enrollments.id, submissions.enrollmentId))
    .innerJoin(programVersions, eq(programVersions.id, enrollments.programVersionId))
    .innerJoin(programs, eq(programs.id, programVersions.programId))
    .innerJoin(user, eq(user.id, enrollments.userId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(cohorts, eq(cohorts.id, enrollments.cohortId))
    .where(
      and(
        eq(programs.organizationId, organizationId),
        inArray(submissions.id, uniqueIds),
      ),
    );

  return new Map(
    rows.map((row) => {
      const display = galleryDisplayFromSnapshot(row.projectId, row.snapshot);
      return [
        row.id,
        {
          id: row.id,
          projectTitle: display.title,
          ownerId: row.ownerId,
          ownerName: row.ownerChosenName?.trim() || row.ownerName,
          ownerEmail: row.ownerEmail,
          cohortId: row.cohortId,
          cohortName: row.cohortName,
        },
      ];
    }),
  );
}

async function loadCommentMetaMap(
  database: Database,
  commentIds: readonly string[],
): Promise<Map<string, CommentMeta>> {
  const uniqueIds = [...new Set(commentIds.filter(Boolean))];
  if (!uniqueIds.length) return new Map();

  const rows = await database
    .select({
      id: galleryComments.id,
      submissionId: galleryComments.submissionId,
      body: galleryComments.body,
      authorId: galleryComments.authorUserId,
      authorName: user.name,
      authorChosenName: profiles.chosenName,
      authorEmail: user.email,
      moderationStatus: galleryComments.moderationStatus,
      updatedAt: galleryComments.updatedAt,
    })
    .from(galleryComments)
    .innerJoin(user, eq(user.id, galleryComments.authorUserId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(inArray(galleryComments.id, uniqueIds));

  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        submissionId: row.submissionId,
        body: row.body,
        authorId: row.authorId,
        authorName: row.authorChosenName?.trim() || row.authorName,
        authorEmail: row.authorEmail,
        moderationStatus: row.moderationStatus as ModerationStatus,
        updatedAt: row.updatedAt,
      },
    ]),
  );
}

export async function loadModerationHubData(input: {
  actorUserId: string;
  view?: ModerationHubView;
  targetType?: ModerationTargetFilter;
  reason?: string;
  status?: ModerationQueueStatusFilter;
  search?: string;
  page?: number;
  pageSize?: number;
  database?: Database;
}): Promise<ModerationHubData> {
  const database = input.database ?? db;
  const context = await requireCommunityContext(
    input.actorUserId,
    "moderation:manage",
    database,
  );
  const isAdmin = context.viewer.roles.includes("administrator");
  const staffedCohortIds = context.viewer.staffedCohortIds;
  const activeView: ModerationHubView = input.view ?? "cola";
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 10;
  const search = input.search?.trim().toLowerCase() ?? "";
  const targetFilter: ModerationTargetFilter = input.targetType ?? "all";
  const statusFilter: ModerationQueueStatusFilter = input.status ?? "all";
  const reasonFilter =
    input.reason && input.reason in REPORT_REASON_LABELS
      ? (input.reason as ReportReason)
      : undefined;

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [pendingReports, recentActions, moderatedComments, resolvedRecentReports] =
    await Promise.all([
      database
        .select()
        .from(contentReports)
        .where(
          and(
            inArray(contentReports.targetType, ["submission", "comment"]),
            or(eq(contentReports.status, "open"), eq(contentReports.status, "reviewing")),
          ),
        )
        .orderBy(asc(contentReports.createdAt)),
      database
        .select()
        .from(moderationActions)
        .where(inArray(moderationActions.targetType, ["submission", "comment"]))
        .orderBy(desc(moderationActions.createdAt))
        .limit(200),
      database
        .select({
          id: galleryComments.id,
          submissionId: galleryComments.submissionId,
          body: galleryComments.body,
          authorId: galleryComments.authorUserId,
          authorName: user.name,
          authorChosenName: profiles.chosenName,
          authorEmail: user.email,
          moderationStatus: galleryComments.moderationStatus,
          updatedAt: galleryComments.updatedAt,
        })
        .from(galleryComments)
        .innerJoin(user, eq(user.id, galleryComments.authorUserId))
        .leftJoin(profiles, eq(profiles.userId, user.id))
        .where(ne(galleryComments.moderationStatus, "visible"))
        .orderBy(desc(galleryComments.updatedAt))
        .limit(200),
      database
        .select({
          id: contentReports.id,
          targetType: contentReports.targetType,
          targetId: contentReports.targetId,
        })
        .from(contentReports)
        .where(
          and(
            inArray(contentReports.targetType, ["submission", "comment"]),
            or(eq(contentReports.status, "resolved"), eq(contentReports.status, "dismissed")),
            gte(contentReports.resolvedAt, thirtyDaysAgo),
          ),
        ),
    ]);

  // Collect all comment IDs & submission IDs needed for resolution
  const commentIds = new Set<string>();
  const submissionIds = new Set<string>();
  const userIds = new Set<string>();

  for (const report of pendingReports) {
    userIds.add(report.reporterUserId);
    if (report.assignedToUserId) userIds.add(report.assignedToUserId);
    if (report.targetType === "comment") commentIds.add(report.targetId);
    if (report.targetType === "submission") submissionIds.add(report.targetId);
  }
  for (const action of recentActions) {
    userIds.add(action.actorUserId);
    if (action.targetType === "comment") commentIds.add(action.targetId);
    if (action.targetType === "submission") submissionIds.add(action.targetId);
  }
  for (const comment of moderatedComments) {
    commentIds.add(comment.id);
    submissionIds.add(comment.submissionId);
  }
  for (const resolved of resolvedRecentReports) {
    if (resolved.targetType === "comment") commentIds.add(resolved.targetId);
    if (resolved.targetType === "submission") submissionIds.add(resolved.targetId);
  }

  const [commentMap, userMap] = await Promise.all([
    loadCommentMetaMap(database, [...commentIds]),
    loadUserNamesMap(database, [...userIds]),
  ]);

  for (const comment of commentMap.values()) {
    submissionIds.add(comment.submissionId);
  }

  const submissionMap = await loadSubmissionMetaMap(
    database,
    context.organizationId,
    [...submissionIds],
  );

  // Count open/reviewing reports per target for sibling grouping
  const targetReportCounts = new Map<string, number>();
  for (const report of pendingReports) {
    const key = `${report.targetType}:${report.targetId}`;
    targetReportCounts.set(key, (targetReportCounts.get(key) ?? 0) + 1);
  }

  // Build scoped queue items
  const allQueueItems: ModerationQueueRecord[] = [];
  for (const report of pendingReports) {
    const targetType = report.targetType as ModerationTargetType;
    if (targetType === "submission") {
      const submission = submissionMap.get(report.targetId);
      if (!submission) continue;
      if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
      const reason = (
        report.reasonCode in REPORT_REASON_LABELS
          ? report.reasonCode
          : "other_safety_concern"
      ) as ReportReason;
      allQueueItems.push({
        id: report.id,
        targetType: "submission",
        targetId: report.targetId,
        submissionId: submission.id,
        projectTitle: submission.projectTitle,
        commentExcerpt: null,
        authorId: submission.ownerId,
        authorName: submission.ownerName,
        authorEmail: submission.ownerEmail,
        cohortId: submission.cohortId,
        cohortName: submission.cohortName,
        reporterId: report.reporterUserId,
        reporterName: userMap.get(report.reporterUserId)?.name ?? "Usuario",
        reason,
        severity: REPORT_REASON_SEVERITY[reason],
        details: report.details,
        status: report.status === "reviewing" ? "reviewing" : "open",
        assignedToUserId: report.assignedToUserId,
        assignedToName: report.assignedToUserId
          ? (userMap.get(report.assignedToUserId)?.name ?? "Staff")
          : null,
        createdAt: report.createdAt,
        relatedReportCount: targetReportCounts.get(`submission:${report.targetId}`) ?? 1,
      });
    } else if (targetType === "comment") {
      const comment = commentMap.get(report.targetId);
      if (!comment) continue;
      const submission = submissionMap.get(comment.submissionId);
      if (!submission) continue;
      if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
      const reason = (
        report.reasonCode in REPORT_REASON_LABELS
          ? report.reasonCode
          : "other_safety_concern"
      ) as ReportReason;
      allQueueItems.push({
        id: report.id,
        targetType: "comment",
        targetId: comment.id,
        submissionId: submission.id,
        projectTitle: submission.projectTitle,
        commentExcerpt: comment.body,
        authorId: comment.authorId,
        authorName: comment.authorName,
        authorEmail: comment.authorEmail,
        cohortId: submission.cohortId,
        cohortName: submission.cohortName,
        reporterId: report.reporterUserId,
        reporterName: userMap.get(report.reporterUserId)?.name ?? "Usuario",
        reason,
        severity: REPORT_REASON_SEVERITY[reason],
        details: report.details,
        status: report.status === "reviewing" ? "reviewing" : "open",
        assignedToUserId: report.assignedToUserId,
        assignedToName: report.assignedToUserId
          ? (userMap.get(report.assignedToUserId)?.name ?? "Staff")
          : null,
        createdAt: report.createdAt,
        relatedReportCount: targetReportCounts.get(`comment:${comment.id}`) ?? 1,
      });
    }
  }

  // Sort queue by severity (high -> medium -> low), then oldest first
  allQueueItems.sort((a, b) => {
    const sevDiff = severityRank(a.severity) - severityRank(b.severity);
    if (sevDiff !== 0) return sevDiff;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  // Build currently moderated content (submissions + comments)
  const submissionActionsByTarget = new Map<string, (typeof recentActions)[number][]>();
  const latestCommentActionByTarget = new Map<string, (typeof recentActions)[number]>();
  for (const action of recentActions) {
    if (action.targetType === "submission") {
      const list = submissionActionsByTarget.get(action.targetId) ?? [];
      list.push(action);
      submissionActionsByTarget.set(action.targetId, list);
    } else if (action.targetType === "comment") {
      if (!latestCommentActionByTarget.has(action.targetId)) {
        latestCommentActionByTarget.set(action.targetId, action);
      }
    }
  }

  const allModeratedItems: ModeratedContentRecord[] = [];
  for (const [submissionId, actions] of submissionActionsByTarget) {
    const currentStatus = moderationStatusFor(actions);
    if (currentStatus === "visible") continue;
    const submission = submissionMap.get(submissionId);
    if (!submission) continue;
    if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
    const latestStateAction =
      actions.find(
        (a) => a.action === "content_hidden" || a.action === "content_removed",
      ) ?? actions[0];
    allModeratedItems.push({
      targetType: "submission",
      targetId: submission.id,
      submissionId: submission.id,
      projectTitle: submission.projectTitle,
      commentExcerpt: null,
      authorId: submission.ownerId,
      authorName: submission.ownerName,
      cohortName: submission.cohortName,
      moderationStatus: currentStatus,
      lastAction: latestStateAction.action,
      lastActionReason: latestStateAction.reason,
      lastActorName: userMap.get(latestStateAction.actorUserId)?.name ?? "Staff",
      lastActionAt: latestStateAction.createdAt,
    });
  }

  for (const comment of moderatedComments) {
    const submission = submissionMap.get(comment.submissionId);
    if (!submission) continue;
    if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
    const latestAction = latestCommentActionByTarget.get(comment.id);
    const status = comment.moderationStatus === "removed" ? "removed" : "hidden";
    allModeratedItems.push({
      targetType: "comment",
      targetId: comment.id,
      submissionId: submission.id,
      projectTitle: submission.projectTitle,
      commentExcerpt: comment.body,
      authorId: comment.authorId,
      authorName: comment.authorChosenName?.trim() || comment.authorName,
      cohortName: submission.cohortName,
      moderationStatus: status,
      lastAction:
        latestAction?.action ??
        (status === "removed" ? "comment_removed" : "comment_hidden"),
      lastActionReason: latestAction?.reason ?? "Retirado por autor o moderación",
      lastActorName: latestAction
        ? (userMap.get(latestAction.actorUserId)?.name ?? "Staff")
        : (comment.authorChosenName?.trim() || comment.authorName),
      lastActionAt: latestAction?.createdAt ?? comment.updatedAt,
    });
  }

  allModeratedItems.sort((a, b) => b.lastActionAt.getTime() - a.lastActionAt.getTime());

  // Build scoped history items
  const allHistoryItems: ModerationHistoryRecord[] = [];
  for (const action of recentActions) {
    const targetType = action.targetType as ModerationTargetType;
    if (targetType === "submission") {
      const submission = submissionMap.get(action.targetId);
      if (!submission) continue;
      if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
      allHistoryItems.push({
        id: action.id,
        reportId: action.reportId,
        action: action.action,
        targetType: "submission",
        targetId: action.targetId,
        submissionId: submission.id,
        projectTitle: submission.projectTitle,
        commentExcerpt: null,
        actorName: userMap.get(action.actorUserId)?.name ?? "Staff",
        reason: action.reason,
        createdAt: action.createdAt,
      });
    } else if (targetType === "comment") {
      const comment = commentMap.get(action.targetId);
      const submission = comment ? submissionMap.get(comment.submissionId) : undefined;
      if (!comment || !submission) continue;
      if (!isCohortInScope(isAdmin, staffedCohortIds, submission.cohortId)) continue;
      allHistoryItems.push({
        id: action.id,
        reportId: action.reportId,
        action: action.action,
        targetType: "comment",
        targetId: action.targetId,
        submissionId: submission.id,
        projectTitle: submission.projectTitle,
        commentExcerpt: comment.body,
        actorName: userMap.get(action.actorUserId)?.name ?? "Staff",
        reason: action.reason,
        createdAt: action.createdAt,
      });
    }
  }

  // Count resolved reports in last 30 days within scope
  let resolvedLast30DaysCount = 0;
  for (const resolved of resolvedRecentReports) {
    if (resolved.targetType === "submission") {
      const sub = submissionMap.get(resolved.targetId);
      if (sub && isCohortInScope(isAdmin, staffedCohortIds, sub.cohortId)) {
        resolvedLast30DaysCount += 1;
      }
    } else if (resolved.targetType === "comment") {
      const comment = commentMap.get(resolved.targetId);
      const sub = comment ? submissionMap.get(comment.submissionId) : undefined;
      if (sub && isCohortInScope(isAdmin, staffedCohortIds, sub.cohortId)) {
        resolvedLast30DaysCount += 1;
      }
    }
  }

  const kpis: ModerationHubKpis = {
    openCount: allQueueItems.filter((item) => item.status === "open").length,
    reviewingCount: allQueueItems.filter((item) => item.status === "reviewing").length,
    totalPendingCount: allQueueItems.length,
    highSeverityCount: allQueueItems.filter((item) => item.severity === "high").length,
    moderatedContentCount: allModeratedItems.length,
    resolvedLast30DaysCount,
  };

  // Apply view-specific filters
  const filteredQueue = allQueueItems.filter((item) => {
    if (targetFilter !== "all" && item.targetType !== targetFilter) return false;
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (reasonFilter && item.reason !== reasonFilter) return false;
    if (search) {
      const haystack = [
        item.projectTitle,
        item.commentExcerpt ?? "",
        item.authorName,
        item.reporterName,
        item.details ?? "",
        REPORT_REASON_LABELS[item.reason],
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const filteredModerated = allModeratedItems.filter((item) => {
    if (targetFilter !== "all" && item.targetType !== targetFilter) return false;
    if (search) {
      const haystack = [
        item.projectTitle,
        item.commentExcerpt ?? "",
        item.authorName,
        item.lastActorName,
        item.lastActionReason,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const filteredHistory = allHistoryItems.filter((item) => {
    if (targetFilter !== "all" && item.targetType !== targetFilter) return false;
    if (search) {
      const haystack = [
        item.projectTitle,
        item.commentExcerpt ?? "",
        item.actorName,
        item.reason,
        MODERATION_ACTION_LABELS[item.action] ?? item.action,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  return {
    activeView,
    isAdmin,
    kpis,
    queue: paginate(filteredQueue, activeView === "cola" ? page : 1, pageSize),
    moderated: paginate(
      filteredModerated,
      activeView === "moderados" ? page : 1,
      pageSize,
    ),
    history: paginate(filteredHistory, activeView === "historial" ? page : 1, pageSize),
  };
}

async function resolveTargetScope(
  database: Database,
  organizationId: string,
  targetType: ModerationTargetType,
  targetId: string,
): Promise<{ submissionId: string; cohortId: string | null }> {
  if (targetType === "submission") {
    const map = await loadSubmissionMetaMap(database, organizationId, [targetId]);
    const sub = map.get(targetId);
    if (!sub) throw new ResourceNotFoundError("Gallery submission");
    return { submissionId: sub.id, cohortId: sub.cohortId };
  }
  const commentMap = await loadCommentMetaMap(database, [targetId]);
  const comment = commentMap.get(targetId);
  if (!comment) throw new ResourceNotFoundError("Gallery comment");
  const subMap = await loadSubmissionMetaMap(database, organizationId, [
    comment.submissionId,
  ]);
  const sub = subMap.get(comment.submissionId);
  if (!sub) throw new ResourceNotFoundError("Gallery submission");
  return { submissionId: sub.id, cohortId: sub.cohortId };
}

export async function claimModerationReport(input: {
  actorUserId: string;
  reportId: string;
  database?: Database;
}): Promise<{ submissionId: string }> {
  const database = input.database ?? db;
  const context = await requireCommunityContext(
    input.actorUserId,
    "moderation:manage",
    database,
  );
  const isAdmin = context.viewer.roles.includes("administrator");

  const [report] = await database
    .select()
    .from(contentReports)
    .where(eq(contentReports.id, input.reportId))
    .limit(1);
  if (!report) throw new ResourceNotFoundError("Content report");
  if (report.status !== "open" && report.status !== "reviewing") {
    throw new CommunityDomainError(
      "invalid_transition",
      "Este reporte ya fue cerrado.",
    );
  }

  const targetType = report.targetType as ModerationTargetType;
  const scope = await resolveTargetScope(
    database,
    context.organizationId,
    targetType,
    report.targetId,
  );
  if (!isCohortInScope(isAdmin, context.viewer.staffedCohortIds, scope.cohortId)) {
    throw new AuthorizationDeniedError("moderation:manage");
  }

  const now = new Date();
  await database.transaction(async (tx) => {
    await tx
      .update(contentReports)
      .set({
        status: "reviewing",
        assignedToUserId: input.actorUserId,
        updatedAt: now,
      })
      .where(eq(contentReports.id, report.id));

    await tx.insert(moderationActions).values({
      reportId: report.id,
      actorUserId: input.actorUserId,
      action: "report_claimed",
      targetType,
      targetId: report.targetId,
      reason: "Caso tomado en revisión",
      createdAt: now,
    });
  });

  return { submissionId: scope.submissionId };
}

export async function resolveModerationReport(input: {
  actorUserId: string;
  reportId: string;
  decision: ModerationDecision;
  note?: string | null;
  database?: Database;
}): Promise<{ submissionId: string; closedCount: number }> {
  const database = input.database ?? db;
  const context = await requireCommunityContext(
    input.actorUserId,
    "moderation:manage",
    database,
  );
  const isAdmin = context.viewer.roles.includes("administrator");

  const [report] = await database
    .select()
    .from(contentReports)
    .where(eq(contentReports.id, input.reportId))
    .limit(1);
  if (!report) throw new ResourceNotFoundError("Content report");
  if (report.status !== "open" && report.status !== "reviewing") {
    throw new CommunityDomainError(
      "invalid_transition",
      "Este reporte ya fue resuelto anteriormente.",
    );
  }

  const targetType = report.targetType as ModerationTargetType;
  const scope = await resolveTargetScope(
    database,
    context.organizationId,
    targetType,
    report.targetId,
  );
  if (!isCohortInScope(isAdmin, context.viewer.staffedCohortIds, scope.cohortId)) {
    throw new AuthorizationDeniedError("moderation:manage");
  }

  const defaultReasons: Record<ModerationDecision, string> = {
    hide:
      targetType === "comment"
        ? "Comentario ocultado desde la cola de moderación"
        : "Proyecto ocultado desde la cola de moderación",
    remove:
      targetType === "comment"
        ? "Comentario eliminado por incumplir las normas"
        : "Proyecto eliminado por incumplir las normas",
    dismiss: "Sin infracción detectada tras revisión",
  };
  const reasonText = input.note?.trim().slice(0, 500) || defaultReasons[input.decision];

  const resolutionValue =
    input.decision === "hide"
      ? "content_hidden"
      : input.decision === "remove"
        ? "content_removed"
        : "no_action";
  const nextReportStatus = input.decision === "dismiss" ? "dismissed" : "resolved";
  const actionName =
    input.decision === "dismiss"
      ? "report_dismissed"
      : targetType === "comment"
        ? input.decision === "hide"
          ? "comment_hidden"
          : "comment_removed"
        : input.decision === "hide"
          ? "content_hidden"
          : "content_removed";

  const now = new Date();
  let closedCount = 1;

  await database.transaction(async (tx) => {
    if (input.decision === "hide" || input.decision === "remove") {
      if (targetType === "comment") {
        await tx
          .update(galleryComments)
          .set({
            moderationStatus: input.decision === "hide" ? "hidden" : "removed",
            updatedAt: now,
          })
          .where(eq(galleryComments.id, report.targetId));
      }

      // Close this report plus any sibling open/reviewing reports for the same target
      const updated = await tx
        .update(contentReports)
        .set({
          status: nextReportStatus,
          assignedToUserId: input.actorUserId,
          resolution: resolutionValue,
          resolvedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(contentReports.targetType, targetType),
            eq(contentReports.targetId, report.targetId),
            or(eq(contentReports.status, "open"), eq(contentReports.status, "reviewing")),
          ),
        )
        .returning({ id: contentReports.id });
      closedCount = Math.max(1, updated.length);
    } else {
      await tx
        .update(contentReports)
        .set({
          status: nextReportStatus,
          assignedToUserId: input.actorUserId,
          resolution: resolutionValue,
          resolvedAt: now,
          updatedAt: now,
        })
        .where(eq(contentReports.id, report.id));
    }

    await tx.insert(moderationActions).values({
      reportId: report.id,
      actorUserId: input.actorUserId,
      action: actionName,
      targetType,
      targetId: report.targetId,
      reason: reasonText,
      createdAt: now,
    });
  });

  return { submissionId: scope.submissionId, closedCount };
}

export async function restoreModeratedContent(input: {
  actorUserId: string;
  targetType: ModerationTargetType;
  targetId: string;
  note?: string | null;
  database?: Database;
}): Promise<{ submissionId: string }> {
  const database = input.database ?? db;
  const context = await requireCommunityContext(
    input.actorUserId,
    "moderation:manage",
    database,
  );
  const isAdmin = context.viewer.roles.includes("administrator");

  const scope = await resolveTargetScope(
    database,
    context.organizationId,
    input.targetType,
    input.targetId,
  );
  if (!isCohortInScope(isAdmin, context.viewer.staffedCohortIds, scope.cohortId)) {
    throw new AuthorizationDeniedError("moderation:manage");
  }

  const now = new Date();
  const reasonText =
    input.note?.trim().slice(0, 500) ||
    (input.targetType === "comment"
      ? "Comentario restaurado por moderación"
      : "Proyecto restaurado por moderación");

  await database.transaction(async (tx) => {
    if (input.targetType === "comment") {
      await tx
        .update(galleryComments)
        .set({ moderationStatus: "visible", updatedAt: now })
        .where(eq(galleryComments.id, input.targetId));
    }

    await tx.insert(moderationActions).values({
      actorUserId: input.actorUserId,
      action: input.targetType === "comment" ? "comment_restored" : "content_restored",
      targetType: input.targetType,
      targetId: input.targetId,
      reason: reasonText,
      createdAt: now,
    });
  });

  return { submissionId: scope.submissionId };
}

export async function reportGalleryComment(input: {
  actorUserId: string;
  commentId: string;
  reason: ReportReason;
  details?: string | null;
  database?: Database;
}): Promise<{ submissionId: string }> {
  const database = input.database ?? db;
  const context = await requireCommunityContext(
    input.actorUserId,
    "gallery:read",
    database,
  );
  if (!context.flags.galleryEnabled) {
    throw new CommunityDomainError("feature_disabled", "La galería no está habilitada.");
  }

  const [comment] = await database
    .select()
    .from(galleryComments)
    .where(eq(galleryComments.id, input.commentId))
    .limit(1);
  if (!comment || comment.moderationStatus !== "visible") {
    throw new ResourceNotFoundError("Gallery comment");
  }
  if (comment.authorUserId === input.actorUserId) {
    throw new CommunityDomainError(
      "forbidden",
      "No puedes reportar tu propio comentario.",
    );
  }

  const subMap = await loadSubmissionMetaMap(database, context.organizationId, [
    comment.submissionId,
  ]);
  const sub = subMap.get(comment.submissionId);
  if (!sub) throw new ResourceNotFoundError("Gallery submission");

  const access = decideGalleryAccess(
    context.viewer,
    {
      id: sub.id,
      ownerId: sub.ownerId,
      cohortIds: sub.cohortId ? [sub.cohortId] : [],
      visibility: "verified_users",
      moderationStatus: "visible",
      published: true,
      rubricVersionId: "v1",
      rubricCriterionIds: [],
    },
    context.flags,
  );
  if (!access.allowed) {
    throw new AuthorizationDeniedError("gallery:read");
  }

  const [existing] = await database
    .select({ id: contentReports.id })
    .from(contentReports)
    .where(
      and(
        eq(contentReports.targetType, "comment"),
        eq(contentReports.targetId, comment.id),
        eq(contentReports.reporterUserId, input.actorUserId),
        or(eq(contentReports.status, "open"), eq(contentReports.status, "reviewing")),
      ),
    )
    .limit(1);

  if (existing) {
    throw new CommunityDomainError(
      "invalid_transition",
      "Ya enviaste un reporte pendiente para este comentario.",
    );
  }

  const cleanedDetails = input.details?.trim().slice(0, 500) || null;
  await database.insert(contentReports).values({
    reporterUserId: input.actorUserId,
    targetType: "comment",
    targetId: comment.id,
    reasonCode: input.reason,
    details: cleanedDetails,
    status: "open",
  });

  return { submissionId: comment.submissionId };
}
