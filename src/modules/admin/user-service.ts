import { randomInt } from "node:crypto";
import { and, count, desc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import {
  account,
  announcements,
  attendanceCheckIns,
  cohortInvitations,
  enrollments,
  evaluationOverrides,
  evaluationRuns,
  interventionNotes,
  mentoringAssignments,
  moderationActions,
  roleAssignments,
  session as authSession,
  skillDiagnostics,
  submissions,
  user,
} from "@/db/schema";
import { recordAuditEvent } from "@/modules/audit/service";
import { getTodayAttendanceDate } from "@/modules/attendance/service";
import { hashPassword } from "@/modules/auth/password";
import { requirePermission } from "@/modules/authorization/service";
import type { PlatformRole } from "@/modules/authorization/policy";
import { provisionVerifiedLearner } from "@/modules/enrollment/service";
import { enqueueMail } from "@/modules/mail/outbox";
import { adminCreatedAccountEmail } from "@/modules/mail/templates";
import { getEnvironment } from "@/shared/env";
import { ApplicationError } from "@/shared/errors";

// better-auth looks up credential accounts by this exact issuer (see sign-in.mjs).
// Using "credential" alone makes sign-in fail with "User not found".
const CREDENTIAL_ISSUER = "local:credential";

const LOWERCASE = "abcdefghijkmnopqrstuvwxyz";
const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*-_=+";
const ALL_CHARS = LOWERCASE + UPPERCASE + DIGITS + SYMBOLS;

export function generateTemporaryPassword(length = 16): string {
  const safeLength = Math.max(12, Math.min(length, 64));
  const chars: string[] = [
    LOWERCASE[randomInt(LOWERCASE.length)]!,
    UPPERCASE[randomInt(UPPERCASE.length)]!,
    DIGITS[randomInt(DIGITS.length)]!,
    SYMBOLS[randomInt(SYMBOLS.length)]!,
  ];

  while (chars.length < safeLength) {
    chars.push(ALL_CHARS[randomInt(ALL_CHARS.length)]!);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }

  return chars.join("");
}

export type AdminCreateUserInput = {
  actorUserId: string;
  organizationId: string;
  name: string;
  email: string;
  roles: PlatformRole[];
  password?: string;
  emailVerified?: boolean;
  sendWelcomeEmail?: boolean;
};

export type AdminCreateUserResult = {
  userId: string;
  email: string;
  name: string;
  roles: PlatformRole[];
  temporaryPassword: string;
  emailSent: boolean;
};

export async function createUserAsAdmin(
  input: AdminCreateUserInput,
): Promise<AdminCreateUserResult> {
  const actor = await requirePermission(input.actorUserId, input.organizationId, "role:manage");

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2 || name.length > 120) {
    throw new ApplicationError(
      "INVALID_NAME",
      "El nombre debe tener entre 2 y 120 caracteres.",
      400,
    );
  }
  if (!email) {
    throw new ApplicationError("INVALID_EMAIL", "Escribe un correo válido.", 400);
  }

  const uniqueRoles = Array.from(new Set(input.roles));
  if (
    uniqueRoles.includes("developer_administrator") &&
    !actor.organizationRoles.includes("developer_administrator")
  ) {
    throw new ApplicationError(
      "AUTHORIZATION_DENIED",
      "Solo una administración técnica puede asignar el rol de administración técnica.",
      403,
    );
  }

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(sql`lower(${user.email}) = ${email}`)
    .limit(1);

  if (existing) {
    throw new ApplicationError(
      "EMAIL_ALREADY_EXISTS",
      "Ya existe una cuenta registrada con ese correo.",
      409,
    );
  }

  const plainPassword = input.password?.trim() || generateTemporaryPassword(16);
  if (plainPassword.length < 10 || plainPassword.length > 128) {
    throw new ApplicationError(
      "INVALID_PASSWORD",
      "La contraseña debe tener entre 10 y 128 caracteres.",
      400,
    );
  }

  const passwordHash = await hashPassword(plainPassword);
  const emailVerified = input.emailVerified ?? true;
  const sendWelcomeEmail = Boolean(input.sendWelcomeEmail);
  const now = new Date();

  const created = await db.transaction(async (tx) => {
    const [createdUser] = await tx
      .insert(user)
      .values({
        name,
        email,
        emailVerified,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: user.id, name: user.name, email: user.email });

    if (!createdUser) {
      throw new ApplicationError("CREATE_FAILED", "No pudimos crear la cuenta.", 500);
    }

    await tx.insert(account).values({
      accountId: createdUser.id,
      providerId: "credential",
      issuer: CREDENTIAL_ISSUER,
      userId: createdUser.id,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });

    if (uniqueRoles.length > 0) {
      await tx.insert(roleAssignments).values(
        uniqueRoles.map((role) => ({
          userId: createdUser.id,
          organizationId: input.organizationId,
          role,
          grantedByUserId: input.actorUserId,
        })),
      );
    }

    if (sendWelcomeEmail) {
      const environment = getEnvironment();
      const message = adminCreatedAccountEmail(
        createdUser.name,
        createdUser.email,
        plainPassword,
        `${environment.BETTER_AUTH_URL}/iniciar-sesion`,
        uniqueRoles,
      );
      await enqueueMail(
        {
          kind: "account_notification",
          to: createdUser.email,
          ...message,
        },
        tx,
      );
    }

    await recordAuditEvent(tx, {
      actorUserId: input.actorUserId,
      organizationId: input.organizationId,
      eventType: "organization.user_created",
      subjectType: "user",
      subjectId: createdUser.id,
      metadata: {
        email: createdUser.email,
        roles: uniqueRoles,
        emailVerified,
        passwordMode: input.password?.trim() ? "custom" : "generated",
        sendWelcomeEmail,
      },
    });

    return createdUser;
  });

  // Verified students (or accounts without roles yet) get profile + self-paced enrollment now,
  // so the first dashboard visit does not depend on the email-verification hook.
  const needsLearningProvision =
    emailVerified && (uniqueRoles.length === 0 || uniqueRoles.includes("student"));
  if (needsLearningProvision) {
    await provisionVerifiedLearner(created.id);
  }

  return {
    userId: created.id,
    email: created.email,
    name: created.name,
    roles: uniqueRoles,
    temporaryPassword: plainPassword,
    emailSent: sendWelcomeEmail,
  };
}

export type AdminPasswordResetInput = {
  actorUserId: string;
  organizationId: string;
  targetUserId: string;
  password?: string;
};

export type AdminPasswordResetResult = {
  userId: string;
  email: string;
  name: string;
  temporaryPassword: string;
};

export async function resetUserPasswordAsAdmin(
  input: AdminPasswordResetInput,
): Promise<AdminPasswordResetResult> {
  const actor = await requirePermission(input.actorUserId, input.organizationId, "role:manage");

  const [targetUser] = await db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, input.targetUserId))
    .limit(1);

  if (!targetUser) {
    throw new ApplicationError("USER_NOT_FOUND", "La cuenta ya no existe.", 404);
  }

  const targetRoles = await db
    .select({ role: roleAssignments.role })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.organizationId, input.organizationId),
        eq(roleAssignments.userId, input.targetUserId),
      ),
    );

  if (
    targetRoles.some(({ role }) => role === "developer_administrator") &&
    !actor.organizationRoles.includes("developer_administrator")
  ) {
    throw new ApplicationError(
      "AUTHORIZATION_DENIED",
      "Solo una administración técnica puede reiniciar la contraseña de esta cuenta.",
      403,
    );
  }

  const plainPassword = input.password?.trim() || generateTemporaryPassword(16);
  if (plainPassword.length < 10 || plainPassword.length > 128) {
    throw new ApplicationError(
      "INVALID_PASSWORD",
      "La contraseña debe tener entre 10 y 128 caracteres.",
      400,
    );
  }

  const passwordHash = await hashPassword(plainPassword);
  const now = new Date();

  await db.transaction(async (tx) => {
    const [existingCredential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, input.targetUserId), eq(account.providerId, "credential")))
      .limit(1);

    if (existingCredential) {
      await tx
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(account.id, existingCredential.id));
    } else {
      await tx.insert(account).values({
        accountId: input.targetUserId,
        providerId: "credential",
        issuer: CREDENTIAL_ISSUER,
        userId: input.targetUserId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    await tx.delete(authSession).where(eq(authSession.userId, input.targetUserId));

    await recordAuditEvent(tx, {
      actorUserId: input.actorUserId,
      organizationId: input.organizationId,
      eventType: "organization.user_password_reset",
      subjectType: "user",
      subjectId: input.targetUserId,
      metadata: { mode: input.password ? "custom" : "generated" },
    });
  });

  return {
    userId: targetUser.id,
    email: targetUser.email,
    name: targetUser.name,
    temporaryPassword: plainPassword,
  };
}

export type AdminHardDeleteInput = {
  actorUserId: string;
  organizationId: string;
  targetUserId: string;
};

export type AdminHardDeleteResult = {
  userId: string;
  email: string;
  name: string;
};

export async function hardDeleteUserAsAdmin(
  input: AdminHardDeleteInput,
): Promise<AdminHardDeleteResult> {
  const actor = await requirePermission(input.actorUserId, input.organizationId, "role:manage");

  if (input.targetUserId === input.actorUserId) {
    throw new ApplicationError("CANNOT_DELETE_SELF", "No puedes eliminar tu propia cuenta.", 400);
  }

  const [targetUser] = await db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, input.targetUserId))
    .limit(1);

  if (!targetUser) {
    throw new ApplicationError("USER_NOT_FOUND", "La cuenta ya no existe.", 404);
  }

  const targetRoles = await db
    .select({ role: roleAssignments.role })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.organizationId, input.organizationId),
        eq(roleAssignments.userId, input.targetUserId),
      ),
    );

  const isTargetDevAdmin = targetRoles.some(({ role }) => role === "developer_administrator");
  if (isTargetDevAdmin && !actor.organizationRoles.includes("developer_administrator")) {
    throw new ApplicationError(
      "AUTHORIZATION_DENIED",
      "Solo una administración técnica puede eliminar esta cuenta.",
      403,
    );
  }

  const isTargetAdmin = targetRoles.some(
    ({ role }) => role === "administrator" || role === "developer_administrator",
  );
  if (isTargetAdmin) {
    const remainingAdmins = await db
      .select({ userId: roleAssignments.userId })
      .from(roleAssignments)
      .where(
        and(
          eq(roleAssignments.organizationId, input.organizationId),
          ne(roleAssignments.userId, input.targetUserId),
          inArray(roleAssignments.role, ["administrator", "developer_administrator"]),
        ),
      )
      .limit(1);

    if (remainingAdmins.length === 0) {
      throw new ApplicationError(
        "LAST_ADMINISTRATOR",
        "No se puede eliminar la última cuenta con rol de administración.",
        400,
      );
    }
  }

  await db.transaction(async (tx) => {
    // Reassign non-cascading (onDelete: "restrict") authoring references to the actor
    await tx
      .update(announcements)
      .set({ authorUserId: input.actorUserId })
      .where(eq(announcements.authorUserId, input.targetUserId));
    await tx
      .update(mentoringAssignments)
      .set({ assignedByUserId: input.actorUserId })
      .where(eq(mentoringAssignments.assignedByUserId, input.targetUserId));
    await tx
      .update(cohortInvitations)
      .set({ invitedByUserId: input.actorUserId })
      .where(eq(cohortInvitations.invitedByUserId, input.targetUserId));
    await tx
      .update(evaluationOverrides)
      .set({ reviewerUserId: input.actorUserId })
      .where(eq(evaluationOverrides.reviewerUserId, input.targetUserId));
    await tx
      .update(moderationActions)
      .set({ actorUserId: input.actorUserId })
      .where(eq(moderationActions.actorUserId, input.targetUserId));
    await tx
      .update(interventionNotes)
      .set({ authorUserId: input.actorUserId })
      .where(eq(interventionNotes.authorUserId, input.targetUserId));

    // Clean up evaluationOverrides referencing evaluationRuns of the user's submissions (onDelete: "restrict")
    const userEnrollments = await tx
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(eq(enrollments.userId, input.targetUserId));

    if (userEnrollments.length > 0) {
      const userSubmissions = await tx
        .select({ id: submissions.id })
        .from(submissions)
        .where(inArray(submissions.enrollmentId, userEnrollments.map((e) => e.id)));

      if (userSubmissions.length > 0) {
        const runs = await tx
          .select({ id: evaluationRuns.id })
          .from(evaluationRuns)
          .where(inArray(evaluationRuns.submissionId, userSubmissions.map((s) => s.id)));

        if (runs.length > 0) {
          await tx
            .delete(evaluationOverrides)
            .where(inArray(evaluationOverrides.evaluationRunId, runs.map((r) => r.id)));
        }
      }
    }

    await tx.delete(user).where(eq(user.id, input.targetUserId));

    await recordAuditEvent(tx, {
      actorUserId: input.actorUserId,
      organizationId: input.organizationId,
      eventType: "organization.user_deleted",
      subjectType: "user",
      subjectId: input.targetUserId,
      metadata: {
        deletedEmail: targetUser.email,
        deletedName: targetUser.name,
        hardDelete: true,
      },
    });
  });

  return {
    userId: targetUser.id,
    email: targetUser.email,
    name: targetUser.name,
  };
}

export type AdminUserListItem = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: Date;
  lastAccessAt: Date | null;
  roles: PlatformRole[];
  evaluationStatus: "completed" | "in_progress" | "none";
  attendanceCount: number;
  checkedInToday: boolean;
  enrollment: { mode: "self_paced" | "facilitated"; status: string } | null;
};

export type PaginatedAdminUsersResult = {
  items: AdminUserListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export async function listPaginatedAdminUsers({
  organizationId,
  search,
  role,
  page = 1,
  pageSize = 10,
}: {
  organizationId: string;
  search?: string;
  role?: PlatformRole;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedAdminUsersResult> {
  const safePageSize = Math.max(1, Math.min(pageSize, 100));
  const requestedPage = Math.max(1, Math.floor(page));

  const conditions: SQL[] = [];
  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const searchCond = or(ilike(user.name, pattern), ilike(user.email, pattern));
    if (searchCond) conditions.push(searchCond);
  }

  if (role) {
    const matchingRoleUserIds = db
      .select({ userId: roleAssignments.userId })
      .from(roleAssignments)
      .where(
        and(
          eq(roleAssignments.organizationId, organizationId),
          eq(roleAssignments.role, role),
        ),
      );
    conditions.push(inArray(user.id, matchingRoleUserIds));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ value: count() })
    .from(user)
    .where(whereClause);

  const totalCount = countRow?.value ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const safePage = Math.min(requestedPage, totalPages);
  const offset = (safePage - 1) * safePageSize;

  const accounts = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(whereClause)
    .orderBy(desc(user.createdAt))
    .limit(safePageSize)
    .offset(offset);

  const todayDate = getTodayAttendanceDate();
  const userIds = accounts.map((a) => a.id);
  const [rolesRows, enrollmentRows, lastAccessRows, diagnosticRows, attendanceRows] = userIds.length
    ? await Promise.all([
        db
          .select({ userId: roleAssignments.userId, role: roleAssignments.role })
          .from(roleAssignments)
          .where(
            and(
              eq(roleAssignments.organizationId, organizationId),
              inArray(roleAssignments.userId, userIds),
            ),
          ),
        db
          .select({
            userId: enrollments.userId,
            mode: enrollments.mode,
            status: enrollments.status,
          })
          .from(enrollments)
          .where(inArray(enrollments.userId, userIds)),
        db
          .select({
            userId: authSession.userId,
            lastAccessAt: sql<Date>`max(${authSession.updatedAt})`.as("last_access_at"),
          })
          .from(authSession)
          .where(inArray(authSession.userId, userIds))
          .groupBy(authSession.userId),
        db
          .select({
            userId: skillDiagnostics.userId,
            status: skillDiagnostics.status,
          })
          .from(skillDiagnostics)
          .where(inArray(skillDiagnostics.userId, userIds)),
        db
          .select({
            userId: attendanceCheckIns.userId,
            total: count(),
            today: sql<number>`cast(count(*) filter (where ${attendanceCheckIns.attendanceDate} = ${todayDate}) as integer)`,
          })
          .from(attendanceCheckIns)
          .where(
            and(
              eq(attendanceCheckIns.organizationId, organizationId),
              inArray(attendanceCheckIns.userId, userIds),
            ),
          )
          .groupBy(attendanceCheckIns.userId),
      ])
    : [[], [], [], [], []];

  const rolesByUser = new Map<string, PlatformRole[]>();
  for (const row of rolesRows) {
    const existing = rolesByUser.get(row.userId) ?? [];
    existing.push(row.role);
    rolesByUser.set(row.userId, existing);
  }

  const enrollmentByUser = new Map<string, { mode: "self_paced" | "facilitated"; status: string }>();
  for (const row of enrollmentRows) {
    if (!enrollmentByUser.has(row.userId)) {
      enrollmentByUser.set(row.userId, { mode: row.mode, status: row.status });
    }
  }

  const lastAccessByUser = new Map<string, Date>();
  for (const row of lastAccessRows) {
    if (row.lastAccessAt) {
      lastAccessByUser.set(row.userId, new Date(row.lastAccessAt));
    }
  }

  const evaluationStatusByUser = new Map<string, "completed" | "in_progress">();
  for (const row of diagnosticRows) {
    if (row.status === "completed") {
      evaluationStatusByUser.set(row.userId, "completed");
    } else if (!evaluationStatusByUser.has(row.userId)) {
      evaluationStatusByUser.set(row.userId, "in_progress");
    }
  }

  const attendanceByUser = new Map<string, { total: number; checkedInToday: boolean }>();
  for (const row of attendanceRows) {
    attendanceByUser.set(row.userId, {
      total: Number(row.total ?? 0),
      checkedInToday: Number(row.today ?? 0) > 0,
    });
  }

  return {
    items: accounts.map((accountItem) => {
      const attendance = attendanceByUser.get(accountItem.id);
      return {
        ...accountItem,
        lastAccessAt: lastAccessByUser.get(accountItem.id) ?? null,
        roles: rolesByUser.get(accountItem.id) ?? [],
        evaluationStatus: evaluationStatusByUser.get(accountItem.id) ?? "none",
        attendanceCount: attendance?.total ?? 0,
        checkedInToday: attendance?.checkedInToday ?? false,
        enrollment: enrollmentByUser.get(accountItem.id) ?? null,
      };
    }),
    totalCount,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}
