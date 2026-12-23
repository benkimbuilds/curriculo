import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gte, ilike, or } from "drizzle-orm";

import { db } from "@/db";
import { attendanceCheckIns, branches, dailyAttendanceQr, roleAssignments, user } from "@/db/schema";
import type { PlatformRole } from "@/modules/authorization/policy";
import { requirePermission } from "@/modules/authorization/service";
import { zonedDateTimeToUtc } from "@/modules/events/catalog";

const ATTENDANCE_TIMEZONE = "America/Mexico_City";
export const DEFAULT_BRANCH_SLUG = "utopia-elena-poniatowska-amor";
export const DEFAULT_BRANCH_NAME = "UTOPÍA Elena Poniatowska Amor";

export function canRecordAttendance(roles: readonly PlatformRole[]): boolean {
  const isPartnerOnly =
    roles.includes("partner_developer") &&
    !roles.includes("student") &&
    !roles.includes("instructor") &&
    !roles.includes("staff") &&
    !roles.includes("administrator") &&
    !roles.includes("developer_administrator") &&
    !roles.includes("curriculum_editor");
  return !isPartnerOnly;
}

export function getTodayAttendanceDate(now = new Date(), timeZone = ATTENDANCE_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatAttendanceDateLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export async function listOrganizationBranches(organizationId: string) {
  const rows = await db
    .select()
    .from(branches)
    .where(and(eq(branches.organizationId, organizationId), eq(branches.isActive, true)))
    .orderBy(asc(branches.createdAt));

  if (rows.length > 0) return rows;

  await db
    .insert(branches)
    .values({
      organizationId,
      slug: DEFAULT_BRANCH_SLUG,
      name: DEFAULT_BRANCH_NAME,
      timezone: ATTENDANCE_TIMEZONE,
      isActive: true,
    })
    .onConflictDoNothing({
      target: [branches.organizationId, branches.slug],
    });

  return db
    .select()
    .from(branches)
    .where(and(eq(branches.organizationId, organizationId), eq(branches.isActive, true)))
    .orderBy(asc(branches.createdAt));
}

export async function resolveBranch(organizationId: string, branchSlug?: string) {
  const all = await listOrganizationBranches(organizationId);
  if (branchSlug) {
    const match = all.find((branch) => branch.slug === branchSlug);
    if (match) return match;
  }
  const defaultBranch = all.find((branch) => branch.slug === DEFAULT_BRANCH_SLUG);
  const resolved = defaultBranch ?? all[0];
  if (!resolved) {
    throw new Error("No se encontró ninguna sucursal activa para la organización.");
  }
  return resolved;
}

export async function getOrCreateDailyAttendanceQr(
  organizationId: string,
  actorUserId: string,
  branchId: string,
  timeZone = ATTENDANCE_TIMEZONE,
) {
  await requirePermission(actorUserId, organizationId, "attendance:manage");
  const attendanceDate = getTodayAttendanceDate(new Date(), timeZone);

  const [existing] = await db
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.branchId, branchId),
        eq(dailyAttendanceQr.attendanceDate, attendanceDate),
      ),
    )
    .limit(1);

  if (existing) return existing;

  const token = randomBytes(24).toString("base64url");

  await db
    .insert(dailyAttendanceQr)
    .values({
      organizationId,
      branchId,
      attendanceDate,
      token,
      createdByUserId: actorUserId,
    })
    .onConflictDoNothing({
      target: [dailyAttendanceQr.branchId, dailyAttendanceQr.attendanceDate],
    });

  const [resolved] = await db
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.branchId, branchId),
        eq(dailyAttendanceQr.attendanceDate, attendanceDate),
      ),
    )
    .limit(1);

  if (!resolved) {
    throw new Error("No se pudo generar el QR de asistencia del día.");
  }

  return resolved;
}

export function extractTokenFromInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const paramToken = parsed.searchParams.get("token");
    if (paramToken) return paramToken.trim();
  } catch {
    // Not a URL, treat as raw token
  }
  return trimmed;
}

export type AttendanceCheckInResult =
  | {
      ok: true;
      alreadyCheckedIn: boolean;
      checkedInAt: Date;
      attendanceDate: string;
      branchName: string;
    }
  | {
      ok: false;
      reason: "invalid_or_expired" | "forbidden";
      attendanceDate: string;
    };

export async function recordAttendanceByToken(
  userId: string,
  rawToken: string,
): Promise<AttendanceCheckInResult> {
  const token = extractTokenFromInput(rawToken);
  const attendanceDate = getTodayAttendanceDate();

  if (!token) {
    return { ok: false, reason: "invalid_or_expired", attendanceDate };
  }

  const [qr] = await db
    .select({
      id: dailyAttendanceQr.id,
      organizationId: dailyAttendanceQr.organizationId,
      branchId: dailyAttendanceQr.branchId,
      attendanceDate: dailyAttendanceQr.attendanceDate,
      branchName: branches.name,
      branchTimezone: branches.timezone,
    })
    .from(dailyAttendanceQr)
    .innerJoin(branches, eq(dailyAttendanceQr.branchId, branches.id))
    .where(eq(dailyAttendanceQr.token, token))
    .limit(1);

  if (!qr || qr.attendanceDate !== getTodayAttendanceDate(new Date(), qr.branchTimezone)) {
    return { ok: false, reason: "invalid_or_expired", attendanceDate };
  }

  const userRoles = await db
    .select({ role: roleAssignments.role })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.organizationId, qr.organizationId),
        eq(roleAssignments.userId, userId),
      ),
    );

  if (!canRecordAttendance(userRoles.map((r) => r.role))) {
    return { ok: false, reason: "forbidden", attendanceDate: qr.attendanceDate };
  }

  const [existing] = await db
    .select({
      id: attendanceCheckIns.id,
      checkedInAt: attendanceCheckIns.checkedInAt,
    })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.branchId, qr.branchId),
        eq(attendanceCheckIns.attendanceDate, qr.attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .limit(1);

  if (existing) {
    return {
      ok: true,
      alreadyCheckedIn: true,
      checkedInAt: existing.checkedInAt,
      attendanceDate: qr.attendanceDate,
      branchName: qr.branchName,
    };
  }

  const [inserted] = await db
    .insert(attendanceCheckIns)
    .values({
      organizationId: qr.organizationId,
      branchId: qr.branchId,
      attendanceDate: qr.attendanceDate,
      qrId: qr.id,
      userId,
    })
    .onConflictDoNothing({
      target: [
        attendanceCheckIns.branchId,
        attendanceCheckIns.attendanceDate,
        attendanceCheckIns.userId,
      ],
    })
    .returning({ checkedInAt: attendanceCheckIns.checkedInAt });

  if (inserted) {
    return {
      ok: true,
      alreadyCheckedIn: false,
      checkedInAt: inserted.checkedInAt,
      attendanceDate: qr.attendanceDate,
      branchName: qr.branchName,
    };
  }

  const [fallback] = await db
    .select({ checkedInAt: attendanceCheckIns.checkedInAt })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.branchId, qr.branchId),
        eq(attendanceCheckIns.attendanceDate, qr.attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .limit(1);

  return {
    ok: true,
    alreadyCheckedIn: true,
    checkedInAt: fallback?.checkedInAt ?? new Date(),
    attendanceDate: qr.attendanceDate,
    branchName: qr.branchName,
  };
}

export async function getTodayCheckInForUser(organizationId: string, userId: string) {
  const attendanceDate = getTodayAttendanceDate();
  const [row] = await db
    .select({
      id: attendanceCheckIns.id,
      checkedInAt: attendanceCheckIns.checkedInAt,
      attendanceDate: attendanceCheckIns.attendanceDate,
      branchName: branches.name,
    })
    .from(attendanceCheckIns)
    .innerJoin(branches, eq(attendanceCheckIns.branchId, branches.id))
    .where(
      and(
        eq(attendanceCheckIns.organizationId, organizationId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .orderBy(desc(attendanceCheckIns.checkedInAt))
    .limit(1);

  return row ?? null;
}

export async function listTodayCheckIns(organizationId: string, branchId?: string, date?: string) {
  const attendanceDate = date ?? getTodayAttendanceDate();
  const conditions = [
    eq(attendanceCheckIns.organizationId, organizationId),
    eq(attendanceCheckIns.attendanceDate, attendanceDate),
  ];
  if (branchId) {
    conditions.push(eq(attendanceCheckIns.branchId, branchId));
  }

  return db
    .select({
      id: attendanceCheckIns.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      branchName: branches.name,
      checkedInAt: attendanceCheckIns.checkedInAt,
    })
    .from(attendanceCheckIns)
    .innerJoin(user, eq(attendanceCheckIns.userId, user.id))
    .innerJoin(branches, eq(attendanceCheckIns.branchId, branches.id))
    .where(and(...conditions))
    .orderBy(desc(attendanceCheckIns.checkedInAt));
}

export async function listRecentCheckIns(organizationId: string, days = 30) {
  const start = new Date(Date.now() - Math.max(0, days - 1) * 24 * 60 * 60 * 1000);
  const startDate = getTodayAttendanceDate(start);

  return db
    .select({
      attendanceDate: attendanceCheckIns.attendanceDate,
      checkedInAt: attendanceCheckIns.checkedInAt,
      branchName: branches.name,
      name: user.name,
      email: user.email,
    })
    .from(attendanceCheckIns)
    .innerJoin(user, eq(attendanceCheckIns.userId, user.id))
    .innerJoin(branches, eq(attendanceCheckIns.branchId, branches.id))
    .where(
      and(
        eq(attendanceCheckIns.organizationId, organizationId),
        gte(attendanceCheckIns.attendanceDate, startDate),
      ),
    )
    .orderBy(desc(attendanceCheckIns.attendanceDate), desc(attendanceCheckIns.checkedInAt));
}

export async function getAttendanceStats(
  organizationId: string,
): Promise<{ todayCount: number; weekCount: number }> {
  const todayDate = getTodayAttendanceDate();
  const sevenDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  const startDate = getTodayAttendanceDate(sevenDaysAgo);

  const [[todayRow], [weekRow]] = await Promise.all([
    db
      .select({ total: count() })
      .from(attendanceCheckIns)
      .where(
        and(
          eq(attendanceCheckIns.organizationId, organizationId),
          eq(attendanceCheckIns.attendanceDate, todayDate),
        ),
      ),
    db
      .select({ total: count() })
      .from(attendanceCheckIns)
      .where(
        and(
          eq(attendanceCheckIns.organizationId, organizationId),
          gte(attendanceCheckIns.attendanceDate, startDate),
        ),
      ),
  ]);

  return {
    todayCount: Number(todayRow?.total ?? 0),
    weekCount: Number(weekRow?.total ?? 0),
  };
}

export async function searchUsersForAttendance(
  organizationId: string,
  actorUserId: string,
  rawQuery: string,
) {
  await requirePermission(actorUserId, organizationId, "attendance:manage");
  const trimmed = rawQuery.trim();
  const pattern = trimmed ? `%${trimmed}%` : null;

  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
    })
    .from(user)
    .where(pattern ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined)
    .orderBy(asc(user.name))
    .limit(10);
}

export async function recordManualAttendance({
  organizationId,
  actorUserId,
  branchId,
  targetUserId,
  attendanceDate,
  time,
}: {
  organizationId: string;
  actorUserId: string;
  branchId: string;
  targetUserId: string;
  attendanceDate: string;
  time: string | null;
}) {
  await requirePermission(actorUserId, organizationId, "attendance:manage");

  const [targetUser] = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(user.id, targetUserId))
    .limit(1);

  if (!targetUser) {
    throw new Error("No se encontró a la persona seleccionada.");
  }

  let [qr] = await db
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.branchId, branchId),
        eq(dailyAttendanceQr.attendanceDate, attendanceDate),
      ),
    )
    .limit(1);

  if (!qr) {
    const token = randomBytes(24).toString("base64url");
    await db
      .insert(dailyAttendanceQr)
      .values({
        organizationId,
        branchId,
        attendanceDate,
        token,
        createdByUserId: actorUserId,
      })
      .onConflictDoNothing({
        target: [dailyAttendanceQr.branchId, dailyAttendanceQr.attendanceDate],
      });

    [qr] = await db
      .select()
      .from(dailyAttendanceQr)
      .where(
        and(
          eq(dailyAttendanceQr.branchId, branchId),
          eq(dailyAttendanceQr.attendanceDate, attendanceDate),
        ),
      )
      .limit(1);
  }

  if (!qr) {
    throw new Error("No se pudo preparar el registro de asistencia para esa fecha.");
  }

  const todayDate = getTodayAttendanceDate();
  const checkedInAt = time
    ? zonedDateTimeToUtc(attendanceDate, time)
    : attendanceDate === todayDate
      ? new Date()
      : zonedDateTimeToUtc(attendanceDate, "12:00");

  const [existing] = await db
    .select({ id: attendanceCheckIns.id })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.branchId, branchId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
        eq(attendanceCheckIns.userId, targetUserId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(attendanceCheckIns)
      .set({ checkedInAt })
      .where(eq(attendanceCheckIns.id, existing.id));
    return { userName: targetUser.name, alreadyRecorded: true };
  }

  await db.insert(attendanceCheckIns).values({
    organizationId,
    branchId,
    attendanceDate,
    qrId: qr.id,
    userId: targetUserId,
    checkedInAt,
  });

  return { userName: targetUser.name, alreadyRecorded: false };
}

export async function updateAttendanceCheckIn({
  organizationId,
  actorUserId,
  checkInId,
  attendanceDate,
  time,
}: {
  organizationId: string;
  actorUserId: string;
  checkInId: string;
  attendanceDate: string;
  time: string | null;
}) {
  await requirePermission(actorUserId, organizationId, "attendance:manage");

  const [existing] = await db
    .select()
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.id, checkInId),
        eq(attendanceCheckIns.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new Error("No se encontró el registro de asistencia.");
  }

  let qrId = existing.qrId;
  if (attendanceDate !== existing.attendanceDate) {
    const [conflict] = await db
      .select({ id: attendanceCheckIns.id })
      .from(attendanceCheckIns)
      .where(
        and(
          eq(attendanceCheckIns.branchId, existing.branchId),
          eq(attendanceCheckIns.attendanceDate, attendanceDate),
          eq(attendanceCheckIns.userId, existing.userId),
        ),
      )
      .limit(1);
    if (conflict) {
      throw new Error("Esta persona ya tiene una asistencia registrada en esa fecha.");
    }

    let [qr] = await db
      .select()
      .from(dailyAttendanceQr)
      .where(
        and(
          eq(dailyAttendanceQr.branchId, existing.branchId),
          eq(dailyAttendanceQr.attendanceDate, attendanceDate),
        ),
      )
      .limit(1);

    if (!qr) {
      const token = randomBytes(24).toString("base64url");
      await db
        .insert(dailyAttendanceQr)
        .values({
          organizationId,
          branchId: existing.branchId,
          attendanceDate,
          token,
          createdByUserId: actorUserId,
        })
        .onConflictDoNothing({
          target: [dailyAttendanceQr.branchId, dailyAttendanceQr.attendanceDate],
        });

      [qr] = await db
        .select()
        .from(dailyAttendanceQr)
        .where(
          and(
            eq(dailyAttendanceQr.branchId, existing.branchId),
            eq(dailyAttendanceQr.attendanceDate, attendanceDate),
          ),
        )
        .limit(1);
    }
    if (!qr) throw new Error("No se pudo preparar el registro para esa fecha.");
    qrId = qr.id;
  }

  const checkedInAt = time
    ? zonedDateTimeToUtc(attendanceDate, time)
    : zonedDateTimeToUtc(attendanceDate, "12:00");

  await db
    .update(attendanceCheckIns)
    .set({ attendanceDate, qrId, checkedInAt })
    .where(eq(attendanceCheckIns.id, existing.id));
}

export async function deleteAttendanceCheckIn({
  organizationId,
  actorUserId,
  checkInId,
}: {
  organizationId: string;
  actorUserId: string;
  checkInId: string;
}) {
  await requirePermission(actorUserId, organizationId, "attendance:manage");
  await db
    .delete(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.id, checkInId),
        eq(attendanceCheckIns.organizationId, organizationId),
      ),
    );
}
