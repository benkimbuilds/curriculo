import { Download, QrCode, Users } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";

import { AdminQrActions } from "@/components/attendance/admin-qr-actions";
import { AttendanceDateNav } from "@/components/attendance/attendance-date-nav";
import { AttendanceRowActions } from "@/components/attendance/attendance-row-actions";
import { ManualAttendanceModal } from "@/components/attendance/manual-attendance-modal";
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
import { toZonedTime } from "@/modules/events/catalog";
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
  searchParams: Promise<{ sucursal?: string; fecha?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/iniciar-sesion");

  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "attendance:manage");

  const query = await searchParams;
  const branch = await resolveBranch(organizationId, query.sucursal);

  const [dailyQr, origin] = await Promise.all([
    getOrCreateDailyAttendanceQr(organizationId, session.user.id, branch.id, branch.timezone),
    resolveAppOrigin(),
  ]);

  const selectedDate =
    query.fecha && /^\d{4}-\d{2}-\d{2}$/.test(query.fecha)
      ? query.fecha
      : dailyQr.attendanceDate;
  const checkIns = await listTodayCheckIns(organizationId, branch.id, selectedDate);
  const selectedDateLabel = formatAttendanceDateLabel(selectedDate);

  const checkInUrl = `${origin}/asistencia?token=${encodeURIComponent(dailyQr.token)}`;
  const qrSvg = await QRCode.toString(checkInUrl, {
    type: "svg",
    margin: 1,
    width: 340,
    color: {
      dark: "#17141f",
      light: "#ffffff",
    },
  });

  const dateLabel = formatAttendanceDateLabel(dailyQr.attendanceDate);

  return (
    <>
      <div className="app-content app-content--wide attendance-admin attendance-admin__screen">
        <header className="attendance-admin__header">
          <div>
            <p className="eyebrow">Administración · {branch.name}</p>
            <h1>Asistencia del día</h1>
            <p className="attendance-admin__date">{dateLabel}</p>
          </div>
          <div className="attendance-admin__actions">
            <ManualAttendanceModal
              branchId={branch.id}
              branchName={branch.name}
              todayDate={dailyQr.attendanceDate}
            />
            <a className="button button--secondary" href="/api/admin/asistencia/export">
              <Download size={15} />
              Descargar CSV
            </a>
            <Link className="button button--secondary" href="/asistencia">
              <QrCode size={15} />
              Checar mi asistencia
            </Link>
          </div>
        </header>

        <div className="attendance-admin__grid">
          <section className="attendance-card attendance-qr">
            <div className="attendance-card__head">
              <div>
                <h2>Código QR de hoy</h2>
                <p>Válido todo el día en {branch.name}.</p>
              </div>
              <StatusPill tone="good">Activo</StatusPill>
            </div>

            <div className="attendance-qr__stage">
              <div
                aria-label="Código QR de asistencia del día"
                className="attendance-qr__code"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </div>

            <p className="attendance-qr__hint">
              Quienes aún no tengan cuenta serán dirigidos a crearla automáticamente al escanear.
            </p>

            <AdminQrActions checkInUrl={checkInUrl} />
          </section>

          <section className="attendance-card attendance-list">
            <div className="attendance-card__head">
              <div>
                <h2>Asistentes registrados</h2>
                <p className="attendance-list__date-label">{selectedDateLabel}</p>
              </div>
              <StatusPill tone={checkIns.length > 0 ? "good" : "neutral"}>
                {checkIns.length} {checkIns.length === 1 ? "persona" : "personas"}
              </StatusPill>
            </div>

            <AttendanceDateNav
              branchSlug={query.sucursal}
              selectedDate={selectedDate}
              todayDate={dailyQr.attendanceDate}
            />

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
                    <AttendanceRowActions
                      checkInId={entry.id}
                      initialDate={selectedDate}
                      initialTime={toZonedTime(entry.checkedInAt)}
                      userName={entry.name}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="attendance-list__empty">
                <Users aria-hidden size={24} />
                <p>No hay registros en esta fecha.</p>
                <small>
                  {selectedDate === dailyQr.attendanceDate
                    ? "Imprime o proyecta el QR para que las personas registren su entrada."
                    : "Usa «Registrar manual» si necesitas agregar una asistencia de este día."}
                </small>
              </div>
            )}
          </section>
        </div>
      </div>

      <section aria-hidden="true" className="attendance-print-sheet">
        <header className="attendance-print-sheet__brand">
          <div className="attendance-print-sheet__logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="Iquiti" src="/brand/iquiti/logotipo-Iquiti.svg" />
            <span>COMUNIDAD</span>
          </div>
          <span className="attendance-print-sheet__branch">{branch.name}</span>
        </header>

        <div className="attendance-print-sheet__hero">
          <p className="attendance-print-sheet__date">{dateLabel}</p>
          <h1>Registra tu asistencia</h1>
          <p className="attendance-print-sheet__subtitle">
            Escanea este código con la cámara de tu celular al llegar.
          </p>
        </div>

        <div
          className="attendance-print-sheet__qr"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />

        <ol className="attendance-print-sheet__steps">
          <li>
            <span>01</span>
            <div>
              <strong>Abre tu cámara</strong>
              <small>Apunta hacia el código QR.</small>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <strong>Abre el enlace</strong>
              <small>Inicia sesión o crea tu cuenta gratis.</small>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <strong>¡Listo!</strong>
              <small>Tu asistencia queda registrada.</small>
            </div>
          </li>
        </ol>

        <footer className="attendance-print-sheet__footer">
          <span>Código válido únicamente el {dateLabel}</span>
          <span>iquiti.mx</span>
        </footer>
      </section>
    </>
  );
}
