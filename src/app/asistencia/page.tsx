import { CheckCircle2, QrCode, XCircle } from "lucide-react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { AttendanceQrScanner } from "@/components/attendance/qr-scanner";
import { StatusPill } from "@/components/ui";
import {
  formatAttendanceDateLabel,
  getTodayAttendanceDate,
  getTodayCheckInForUser,
  recordAttendanceByToken,
} from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

export default async function AttendanceCheckInPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const session = await getCurrentSession();
  const query = await searchParams;
  if (!session) {
    const nextPath = query.token
      ? `/asistencia?token=${encodeURIComponent(query.token)}`
      : "/asistencia";
    redirect(`/registro?next=${encodeURIComponent(nextPath)}`);
  }
  const organizationId = await resolveDefaultOrganizationId();
  const todayDate = getTodayAttendanceDate();
  const dateLabel = formatAttendanceDateLabel(todayDate);

  const tokenResult = query.token
    ? await recordAttendanceByToken(session.user.id, query.token)
    : null;

  const existingCheckIn =
    tokenResult && tokenResult.ok
      ? { checkedInAt: tokenResult.checkedInAt, branchName: tokenResult.branchName }
      : await getTodayCheckInForUser(organizationId, session.user.id);

  return (
    <AppShell userName={session.user.name}>
      <div className="app-content attendance-checkin">
        <header className="attendance-checkin__header">
          <p className="eyebrow">Asistencia diaria</p>
          <h1>Checar asistencia</h1>
          <p className="lede">{dateLabel}</p>
        </header>

        <section className="panel attendance-checkin__card">
          {tokenResult && !tokenResult.ok ? (
            <div className="attendance-checkin__banner attendance-checkin__banner--err" role="alert">
              <XCircle size={20} />
              <div>
                <strong>
                  {tokenResult.reason === "forbidden"
                    ? "Tu cuenta no registra asistencia"
                    : "Código QR inválido o expirado"}
                </strong>
                <p>
                  {tokenResult.reason === "forbidden"
                    ? "El registro de asistencia está disponible solo para estudiantes, mentores y equipo."
                    : "Pide a un administrador el QR de hoy e intenta de nuevo."}
                </p>
              </div>
            </div>
          ) : null}

          {existingCheckIn ? (
            <div className="attendance-checkin__done">
              <span aria-hidden="true" className="attendance-checkin__done-icon">
                <CheckCircle2 size={28} />
              </span>
              <div>
                <StatusPill tone="good">Asistencia registrada</StatusPill>
                <h2>
                  {tokenResult?.ok && !tokenResult.alreadyCheckedIn
                    ? "¡Listo! Tu asistencia de hoy quedó registrada"
                    : "Ya registraste tu asistencia de hoy"}
                </h2>
                <p>
                  Registrada en <strong>{existingCheckIn.branchName}</strong> a las{" "}
                  <strong>{timeFormatter.format(existingCheckIn.checkedInAt)}</strong> ({dateLabel}).
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="attendance-checkin__intro">
                <QrCode size={22} />
                <div>
                  <h2>Escanea el QR del día</h2>
                  <p>
                    Apunta con la cámara de tu celular al código QR que proyecte el administrador o
                    ábrelo desde aquí.
                  </p>
                </div>
              </div>
              <AttendanceQrScanner />
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
