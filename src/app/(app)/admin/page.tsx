import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CalendarCheck, GraduationCap, QrCode, UserCheck } from "lucide-react";

import { AdminSummaryCharts } from "@/components/admin/admin-summary-charts";
import { ArrowRight, Compass } from "@/components/icons";
import { SidebarUsuariosIcon } from "@/components/sidebar-icons";
import { db } from "@/db";
import { roleAssignments, user } from "@/db/schema";
import { loadAdminSummaryCharts } from "@/modules/admin/summary-metrics";
import { getAttendanceStats } from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";

export default async function AdminPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");
  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "role:manage");
  const [[accounts], [activeAccounts], [mentors], charts, attendanceStats] =
    await Promise.all([
      db.select({ value: count() }).from(user),
      db.select({ value: count() }).from(user).where(eq(user.isActive, true)),
      db
        .select({ value: count() })
        .from(roleAssignments)
        .where(and(eq(roleAssignments.organizationId, organizationId), eq(roleAssignments.role, "instructor"))),
      loadAdminSummaryCharts(organizationId),
      getAttendanceStats(organizationId),
    ]);

  const totalAccounts = accounts?.value ?? 0;
  const totalActiveAccounts = activeAccounts?.value ?? 0;
  const totalMentors = mentors?.value ?? 0;
  const activeRate = totalAccounts > 0 ? Math.round((totalActiveAccounts / totalAccounts) * 100) : 0;

  return (
    <div className="app-content app-content--wide admin-overview">
      <div className="admin-overview__pinned">
        <header className="admin-overview__header">
          <div className="admin-overview__intro">
            <p className="eyebrow">Administración</p>
            <h1>Resumen de operación</h1>
            <p className="lede">Panorama de cuentas, acceso e inscripciones de la organización.</p>
          </div>
          <div className="admin-overview__actions">
            <Link className="button button--secondary" href="/admin/asistencia">
              <QrCode size={16} />
              QR de asistencia
            </Link>
            <Link className="button button--secondary" href="/admin/curriculo">
              <Compass />
              Currículo
            </Link>
            <Link className="button button--primary" href="/admin/usuarios">
              <SidebarUsuariosIcon />
              Gestionar usuarios
              <ArrowRight />
            </Link>
          </div>
        </header>

        <section aria-label="Indicadores clave" className="admin-overview__kpis admin-overview__kpis--three">
        <article className="admin-kpi admin-kpi--highlight">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Cuentas activas</span>
            <span aria-hidden="true" className="admin-kpi__icon admin-kpi__icon--good">
              <UserCheck strokeWidth={1.8} />
            </span>
          </div>
          <div className="admin-kpi__value-row">
            <strong className="admin-kpi__value">{totalActiveAccounts}</strong>
            <span className="admin-kpi__badge">{activeRate}%</span>
          </div>
          <div className="admin-kpi__footer">
            <div aria-hidden="true" className="admin-kpi__bar">
              <span style={{ width: `${activeRate}%` }} />
            </div>
            <small>Con acceso disponible</small>
          </div>
        </article>

        <article className="admin-kpi">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Mentores</span>
            <span aria-hidden="true" className="admin-kpi__icon">
              <GraduationCap strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{totalMentors}</strong>
          <div className="admin-kpi__footer">
            <small>Activos en la organización</small>
          </div>
        </article>

        <article className="admin-kpi">
          <div className="admin-kpi__top">
            <span className="admin-kpi__label">Asistencias de la semana</span>
            <span aria-hidden="true" className="admin-kpi__icon">
              <CalendarCheck strokeWidth={1.8} />
            </span>
          </div>
          <strong className="admin-kpi__value">{attendanceStats.weekCount}</strong>
          <div className="admin-kpi__footer">
            <small>
              {attendanceStats.todayCount} {attendanceStats.todayCount === 1 ? "hoy" : "hoy"}
            </small>
          </div>
        </article>
      </section>
      </div>

      <div className="admin-overview__scroll">
        <AdminSummaryCharts
          accountStatus={charts.accountStatus}
          evaluationOverview={charts.evaluationOverview}
          roleDistribution={charts.roleDistribution}
          signupsTrend={charts.signupsTrend}
        />
      </div>
    </div>
  );
}
