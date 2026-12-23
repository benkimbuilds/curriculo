import { count, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import { roleAssignments, skillDiagnostics, user } from "@/db/schema";
import { getSkillLevel, skillLevels } from "@/modules/skills/scoring";
import { skills } from "@/modules/skills/taxonomy";
import type { SkillLevelId, SkillResults } from "@/modules/skills/types";

export const ROLE_LABELS = {
  student: "Estudiante",
  instructor: "Mentor",
  staff: "Staff",
  administrator: "Administración",
  curriculum_editor: "Edición curricular",
  developer_administrator: "Administración técnica",
  partner_developer: "Partner developer",
} as const;

export type AccountStatusKey = "verified" | "pending" | "inactive";

export type SignupsTrendPoint = {
  weekKey: string;
  label: string;
  value: number;
};

export type AccountStatusPoint = {
  key: AccountStatusKey;
  label: string;
  value: number;
  color: string;
};

export type RoleDistributionPoint = {
  role: keyof typeof ROLE_LABELS;
  label: string;
  value: number;
};

export type EvaluationLevelPoint = {
  id: SkillLevelId;
  label: string;
  range: string;
  value: number;
  color: string;
};

export type EvaluationSkillSummary = {
  id: string;
  label: string;
  score: number;
};

export type EvaluationOverview = {
  evaluatedCount: number;
  totalAccounts: number;
  average: SkillResults | null;
  levelDistribution: EvaluationLevelPoint[];
  topSkills: EvaluationSkillSummary[];
  focusSkills: EvaluationSkillSummary[];
};

const WEEK_COUNT = 6;
const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

function startOfIsoWeek(date: Date): Date {
  const result = new Date(date);
  const day = result.getUTCDay();
  const daysFromMonday = day === 0 ? 6 : day - 1;
  result.setUTCDate(result.getUTCDate() - daysFromMonday);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

function weekKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildEmptyTrend(now = new Date()): SignupsTrendPoint[] {
  const latestWeek = startOfIsoWeek(now);
  const formatter = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
  return Array.from({ length: WEEK_COUNT }, (_, index) => {
    const week = new Date(latestWeek.getTime() - (WEEK_COUNT - 1 - index) * MS_PER_WEEK);
    return {
      weekKey: weekKey(week),
      label: formatter.format(week),
      value: 0,
    };
  });
}

export async function loadAdminSummaryCharts(organizationId: string) {
  const trendScaffold = buildEmptyTrend();
  const rangeStart = new Date(trendScaffold[0]!.weekKey + "T00:00:00.000Z");

  const [signupRows, [statusRow], roleRows, diagnosticRows] = await Promise.all([
    db
      .select({
        week: sql<string>`date_trunc('week', ${user.createdAt} AT TIME ZONE 'UTC')`.as("week"),
        value: count(),
      })
      .from(user)
      .where(gte(user.createdAt, rangeStart))
      .groupBy(sql`date_trunc('week', ${user.createdAt} AT TIME ZONE 'UTC')`),
    db
      .select({
        verified: sql<number>`cast(count(*) filter (where ${user.isActive} and ${user.emailVerified}) as integer)`,
        pending: sql<number>`cast(count(*) filter (where ${user.isActive} and not ${user.emailVerified}) as integer)`,
        inactive: sql<number>`cast(count(*) filter (where not ${user.isActive}) as integer)`,
      })
      .from(user),
    db
      .select({
        role: roleAssignments.role,
        value: count(),
      })
      .from(roleAssignments)
      .where(eq(roleAssignments.organizationId, organizationId))
      .groupBy(roleAssignments.role),
    db
      .select({
        userId: skillDiagnostics.userId,
        phase: skillDiagnostics.phase,
        results: skillDiagnostics.results,
        completedAt: skillDiagnostics.completedAt,
      })
      .from(skillDiagnostics)
      .where(eq(skillDiagnostics.status, "completed")),
  ]);

  const signupByWeek = new Map(
    signupRows.map((row) => {
      const week = startOfIsoWeek(new Date(String(row.week)));
      return [weekKey(week), Number(row.value)];
    }),
  );

  const signupsTrend: SignupsTrendPoint[] = trendScaffold.map((point) => ({
    ...point,
    value: signupByWeek.get(point.weekKey) ?? 0,
  }));

  const accountStatus: AccountStatusPoint[] = [
    {
      key: "verified",
      label: "Verificada",
      value: Number(statusRow?.verified ?? 0),
      color: "#70a885",
    },
    {
      key: "pending",
      label: "Pendiente",
      value: Number(statusRow?.pending ?? 0),
      color: "#f7cd56",
    },
    {
      key: "inactive",
      label: "Desactivada",
      value: Number(statusRow?.inactive ?? 0),
      color: "#68746f",
    },
  ];

  const roleDistribution: RoleDistributionPoint[] = roleRows
    .map((row) => ({
      role: row.role,
      label: ROLE_LABELS[row.role],
      value: Number(row.value),
    }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "es"));

  // Keep each person's most recent completed evaluation (preferring "final" over "baseline")
  const latestByUser = new Map<string, { phase: string; results: SkillResults; completedAt: number }>();
  for (const row of diagnosticRows) {
    if (!row.results) continue;
    const timestamp = row.completedAt ? new Date(row.completedAt).getTime() : 0;
    const existing = latestByUser.get(row.userId);
    if (
      !existing ||
      (row.phase === "final" && existing.phase !== "final") ||
      (row.phase === existing.phase && timestamp > existing.completedAt)
    ) {
      latestByUser.set(row.userId, { phase: row.phase, results: row.results, completedAt: timestamp });
    }
  }

  const evaluatedResults = Array.from(latestByUser.values()).map((entry) => entry.results);
  const evaluatedCount = evaluatedResults.length;
  const totalAccounts = accountStatus.reduce((sum, point) => sum + point.value, 0);

  let average: SkillResults | null = null;
  if (evaluatedCount > 0) {
    const skillAverages = skills.map(({ id }) => {
      const total = evaluatedResults.reduce(
        (sum, result) => sum + (result.skills.find((entry) => entry.skillId === id)?.score ?? 0),
        0,
      );
      return { skillId: id, score: Math.round(total / evaluatedCount) };
    });
    const technical = Math.round(
      evaluatedResults.reduce((sum, result) => sum + result.technical, 0) / evaluatedCount,
    );
    const soft = Math.round(
      evaluatedResults.reduce((sum, result) => sum + result.soft, 0) / evaluatedCount,
    );
    const overall = Math.round(
      evaluatedResults.reduce((sum, result) => sum + result.overall, 0) / evaluatedCount,
    );
    average = { skills: skillAverages, technical, soft, overall };
  }

  const LEVEL_COLORS: Record<SkillLevelId, string> = {
    starting: "#b99c72",
    developing: "#f7cd56",
    capable: "#78aeda",
    strong: "#70a885",
  };

  const levelCounts = new Map<SkillLevelId, number>(skillLevels.map((level) => [level.id, 0]));
  for (const result of evaluatedResults) {
    const level = getSkillLevel(result.overall);
    levelCounts.set(level.id, (levelCounts.get(level.id) ?? 0) + 1);
  }

  const LEVEL_LABELS: Record<SkillLevelId, string> = {
    starting: "Estudiante sin base aún",
    developing: "Estudiante en proceso",
    capable: "Estudiante funcional",
    strong: "Estudiante autónomo",
  };

  const levelDistribution: EvaluationLevelPoint[] = [...skillLevels].reverse().map((level) => {
    const index = skillLevels.findIndex((entry) => entry.id === level.id);
    const next = skillLevels[index + 1];
    return {
      id: level.id,
      label: LEVEL_LABELS[level.id],
      range: next ? `${level.from} a ${next.from - 1}` : `${level.from} a 100`,
      value: levelCounts.get(level.id) ?? 0,
      color: LEVEL_COLORS[level.id],
    };
  });

  const rankedSkills: EvaluationSkillSummary[] = average
    ? skills
        .map((skill) => ({
          id: skill.id,
          label: skill.label,
          score: average!.skills.find((entry) => entry.skillId === skill.id)?.score ?? 0,
        }))
        .sort((left, right) => right.score - left.score)
    : [];

  const evaluationOverview: EvaluationOverview = {
    evaluatedCount,
    totalAccounts,
    average,
    levelDistribution,
    topSkills: rankedSkills.slice(0, 3),
    focusSkills: rankedSkills.slice(-3).reverse(),
  };

  return { signupsTrend, accountStatus, roleDistribution, evaluationOverview };
}
