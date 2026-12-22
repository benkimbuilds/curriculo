import { randomBytes } from "node:crypto";
import { and, count, desc, eq, gte } from "drizzle-orm";

import { db } from "@/db";
import { attendanceCheckIns, dailyAttendanceQr, roleAssignments, user } from "@/db/schema";
import type { PlatformRole } from "@/modules/authorization/policy";
import { requirePermission } from "@/modules/authorization/service";

export function canRecordAttendance(roles: readonly PlatformRole[]): boolean {
  const isPartnerOnly =
    roles.includes("partner_developer") &&
    !roles.includes("student") &&
    !roles.includes("instructor") &&
    !roles.includes("administrator") &&
    !roles.includes("developer_administrator") &&
    !roles.includes("curriculum_editor");
  return !isPartnerOnly;
}

const ATTENDANCE_TIMEZONE = "America/Mexico_City";

export function getTodayAttendanceDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TIMEZONE,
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

export async function getOrCreateDailyAttendanceQr(
  organizationId: string,
  actorUserId: string,
) {
  await requirePermission(actorUserId, organizationId, "role:manage");
  const attendanceDate = getTodayAttendanceDate();

  const [existing] = await db
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.organizationId, organizationId),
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
      attendanceDate,
      token,
      createdByUserId: actorUserId,
    })
    .onConflictDoNothing({
      target: [dailyAttendanceQr.organizationId, dailyAttendanceQr.attendanceDate],
    });

  const [resolved] = await db
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.organizationId, organizationId),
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
    .select()
    .from(dailyAttendanceQr)
    .where(
      and(
        eq(dailyAttendanceQr.token, token),
        eq(dailyAttendanceQr.attendanceDate, attendanceDate),
      ),
    )
    .limit(1);

  if (!qr) {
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
    return { ok: false, reason: "forbidden", attendanceDate };
  }

  const [existing] = await db
    .select({
      id: attendanceCheckIns.id,
      checkedInAt: attendanceCheckIns.checkedInAt,
    })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.organizationId, qr.organizationId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .limit(1);

  if (existing) {
    return {
      ok: true,
      alreadyCheckedIn: true,
      checkedInAt: existing.checkedInAt,
      attendanceDate,
    };
  }

  const [inserted] = await db
    .insert(attendanceCheckIns)
    .values({
      organizationId: qr.organizationId,
      attendanceDate,
      qrId: qr.id,
      userId,
    })
    .onConflictDoNothing({
      target: [
        attendanceCheckIns.organizationId,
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
      attendanceDate,
    };
  }

  const [fallback] = await db
    .select({ checkedInAt: attendanceCheckIns.checkedInAt })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.organizationId, qr.organizationId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .limit(1);

  return {
    ok: true,
    alreadyCheckedIn: true,
    checkedInAt: fallback?.checkedInAt ?? new Date(),
    attendanceDate,
  };
}

export async function getTodayCheckInForUser(organizationId: string, userId: string) {
  const attendanceDate = getTodayAttendanceDate();
  const [row] = await db
    .select({
      id: attendanceCheckIns.id,
      checkedInAt: attendanceCheckIns.checkedInAt,
      attendanceDate: attendanceCheckIns.attendanceDate,
    })
    .from(attendanceCheckIns)
    .where(
      and(
        eq(attendanceCheckIns.organizationId, organizationId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
        eq(attendanceCheckIns.userId, userId),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function listTodayCheckIns(organizationId: string) {
  const attendanceDate = getTodayAttendanceDate();
  return db
    .select({
      id: attendanceCheckIns.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      checkedInAt: attendanceCheckIns.checkedInAt,
    })
    .from(attendanceCheckIns)
    .innerJoin(user, eq(attendanceCheckIns.userId, user.id))
    .where(
      and(
        eq(attendanceCheckIns.organizationId, organizationId),
        eq(attendanceCheckIns.attendanceDate, attendanceDate),
      ),
    )
    .orderBy(desc(attendanceCheckIns.checkedInAt));
}

export async function listRecentCheckIns(organizationId: string, days = 30) {
  const start = new Date(Date.now() - Math.max(0, days - 1) * 24 * 60 * 60 * 1000);
  const startDate = getTodayAttendanceDate(start);

  return db
    .select({
      attendanceDate: attendanceCheckIns.attendanceDate,
      checkedInAt: attendanceCheckIns.checkedInAt,
      name: user.name,
      email: user.email,
    })
    .from(attendanceCheckIns)
    .innerJoin(user, eq(attendanceCheckIns.userId, user.id))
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
