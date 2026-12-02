import "server-only";

import { eq } from "drizzle-orm";

import { db, type Database } from "@/db";
import { profiles, user } from "@/db/schema";
import {
  findActiveEnrollment,
  listCompletedWeekNumbers,
} from "@/modules/enrollment/queries";
import type { PartnerContextDto, PartnerScope } from "./types";

export async function buildPartnerContext(input: {
  partnerId: string;
  userId: string;
  scopes: readonly PartnerScope[];
  database?: Database;
}): Promise<PartnerContextDto> {
  const database = input.database ?? db;
  const dto: PartnerContextDto = {
    partnerId: input.partnerId,
    grantedAt: new Date().toISOString(),
    scopes: [...input.scopes],
  };

  if (input.scopes.length === 0) return dto;

  const needsProfile =
    input.scopes.includes("profile.display_name") ||
    input.scopes.includes("profile.locale") ||
    input.scopes.includes("profile.email");
  const needsLearning =
    input.scopes.includes("learning.enrollment") ||
    input.scopes.includes("learning.current_week") ||
    input.scopes.includes("learning.progress_summary");

  const [account, profile] = needsProfile
    ? await Promise.all([
        database
          .select({ name: user.name, email: user.email })
          .from(user)
          .where(eq(user.id, input.userId))
          .limit(1)
          .then((rows) => rows[0] ?? null),
        database
          .select({
            chosenName: profiles.chosenName,
            locale: profiles.locale,
          })
          .from(profiles)
          .where(eq(profiles.userId, input.userId))
          .limit(1)
          .then((rows) => rows[0] ?? null),
      ])
    : [null, null];

  if (needsProfile) {
    dto.profile = {};
    if (input.scopes.includes("profile.display_name")) {
      dto.profile.displayName = profile?.chosenName || account?.name || undefined;
    }
    if (input.scopes.includes("profile.locale")) {
      dto.profile.locale = profile?.locale || undefined;
    }
    if (input.scopes.includes("profile.email")) {
      dto.profile.email = account?.email || undefined;
    }
  }

  if (needsLearning) {
    const enrollment = await findActiveEnrollment(input.userId);
    const completedWeeks = input.scopes.includes("learning.progress_summary")
      || input.scopes.includes("learning.current_week")
      ? await listCompletedWeekNumbers(input.userId)
      : [];
    const currentWeek =
      completedWeeks.length > 0 ? Math.max(...completedWeeks) + 1 : enrollment ? 1 : null;

    dto.learning = {};
    if (input.scopes.includes("learning.enrollment") && enrollment) {
      dto.learning.enrollmentStatus = enrollment.enrollment.status;
      dto.learning.enrollmentMode = enrollment.enrollment.mode;
    }
    if (input.scopes.includes("learning.current_week")) {
      dto.learning.currentWeek = currentWeek;
    }
    if (input.scopes.includes("learning.progress_summary")) {
      dto.learning.completedWeeks = completedWeeks;
      dto.learning.progressSummary = {
        completedWeekCount: completedWeeks.length,
        activeEnrollment: Boolean(enrollment && enrollment.enrollment.status === "active"),
      };
    }
  }

  return dto;
}
