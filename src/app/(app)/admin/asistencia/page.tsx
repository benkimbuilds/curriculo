import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";

import { AdminQrActions } from "@/components/attendance/admin-qr-actions";
import { Avatar, StatusPill } from "@/components/ui";
import {
  formatAttendanceDateLabel,
  getOrCreateDailyAttendanceQr,
  listTodayCheckIns,
  resolveBranch,
} from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { getEnvironment } from "@/shared/env";

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

async function resolveAppOrigin(): Promise<string> {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  const proto = reqHeaders.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return getEnvironment().BETTER_AUTH_URL.replace(/\/$/, "");
}

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ sucursal?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "role:manage");

  const query = await searchParams;
  const branch = await resolveBranch(organizationId, query.sucursal);

  const [dailyQr, checkIns, origin] = await Promise.all([
    getOrCreateDailyAttendanceQr(organizationId, session.user.id, branch.id, branch.timezone),
    listTodayCheckIns(organizationId, branch.id),
    resolveAppOrigin(),
  ]);

  const checkInUrl = `${origin}/asistencia?token=${encodeURIComponent(dailyQr.token)}`;
  const qrSvg = await QRCode.toString(checkInUrl, {
    type: "svg",
    margin: 2,
    width: 280,
    color: {
      dark: "#0f3028",
      light: "#ffffff",
    },
  });

  const dateLabel = formatAttendanceDateLabel(dailyQr.attendanceDate);

  return (
    <div className="app-content app-content--wide attendance-admin">
      <header className="admin-overview__header">
        <div className="admin-overview__intro">
          <p className="eyebrow">Administración · {branch.name}</p>
          <h1>Asistencia del día</h1>
          <p className="lede">
            Código QR único para todo el día ({dateLabel}) en {branch.name}. Cualquier administrador ve este mismo código.
          </p>
        </div>
        <div className="admin-overview__actions">
          <a className="button button--secondary" href="/api/admin/asistencia/export">
            Descargar CSV
          </a>
          <Link className="button button--secondary" href="/asistencia">
            Checar mi asistencia
          </Link>
        </div>
      </header>

      <div className="attendance-admin__grid">
        <section className="panel attendance-qr">
          <div className="panel__header">
            <div>
              <p className="eyebrow">QR diario</p>
              <h2>Escanea para registrar asistencia</h2>
            </div>
            <StatusPill tone="good">Activo hoy</StatusPill>
          </div>

          <div
            aria-label="Código QR de asistencia del día"
            className="attendance-qr__code"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />

          <p className="attendance-qr__hint">
            Válido únicamente durante el {dateLabel}. Quienes no tengan cuenta serán enviados a registro.
          </p>

          <AdminQrActions checkInUrl={checkInUrl} />
        </section>

        <section className="panel attendance-list">
          <div className="panel__header">
            <div>
              <p className="eyebrow">Registros de hoy</p>
              <h2>Asistentes</h2>
            </div>
            <StatusPill tone="neutral">
              {checkIns.length} {checkIns.length === 1 ? "persona" : "personas"}
            </StatusPill>
          </div>

          {checkIns.length > 0 ? (
            <ul className="attendance-list__items">
              {checkIns.map((entry) => (
                <li className="attendance-list__item" key={entry.id}>
                  <Avatar color="green" name={entry.name} size="sm" />
                  <span className="attendance-list__meta">
                    <strong>{entry.name}</strong>
                    <small>{entry.email}</small>
                  </span>
                  <time dateTime={entry.checkedInAt.toISOString()}>
                    {timeFormatter.format(entry.checkedInAt)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-summary__chart-empty">
              Todavía nadie ha registrado su asistencia hoy. Comparte o proyecta el QR para comenzar.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
