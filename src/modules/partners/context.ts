import "server-only";

import { eq } from "drizzle-orm";

import { db, type Database } from "@/db";
import { profiles, user } from "@/db/schema";
import {
  findActiveEnrollment,
  listCompletedWeekNumbers,
} from "@/modules/enrollment/queries";
import { resolveCurriculumSnapshot } from "./curriculum-snapshot";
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

  const includePersonal = input.scopes.includes("personal");
  const includeCurriculumStatus = input.scopes.includes("curriculum_status");

  const [account, profile, enrollment] = await Promise.all([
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
    findActiveEnrollment(input.userId),
  ]);

  dto.profile = {
    locale: profile?.locale || "es-MX",
  };
  if (enrollment) {
    dto.profile.enrollmentStatus = enrollment.enrollment.status;
    dto.profile.enrollmentMode = enrollment.enrollment.mode;
  }
  if (includePersonal) {
    dto.profile.displayName = profile?.chosenName || account?.name || undefined;
    dto.profile.email = account?.email || undefined;
  }

  if (includeCurriculumStatus) {
    const completedWeeks = await listCompletedWeekNumbers(input.userId);
    const weekNumber =
      completedWeeks.length > 0 ? Math.max(...completedWeeks) + 1 : enrollment ? 1 : null;
    const snapshot =
      typeof weekNumber === "number" ? resolveCurriculumSnapshot(weekNumber) : null;

    dto.curriculum = {
      programName: snapshot?.programName ?? "Fundamentos web · Iquiti",
      weekNumber: snapshot?.weekNumber ?? weekNumber,
      weekTitle: snapshot?.weekTitle,
      moduleTitle: snapshot?.moduleTitle,
      lessonTitle: snapshot?.lessonTitle,
      lessonSlug: snapshot?.lessonSlug,
    };
  }

  return dto;
}
