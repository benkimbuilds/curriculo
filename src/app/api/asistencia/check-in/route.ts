import { NextResponse } from "next/server";

import { recordAttendanceByToken } from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Necesitas una cuenta para registrar tu asistencia." },
      { status: 401 },
    );
  }

  let body: { token?: unknown } = {};
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "Solicitud inválida." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : "";
  const result = await recordAttendanceByToken(session.user.id, token);

  if (!result.ok) {
    if (result.reason === "forbidden") {
      return NextResponse.json(
        {
          ok: false,
          error: "El registro de asistencia está disponible solo para estudiantes, mentores y equipo.",
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: "Este código QR no es válido o ya expiró (solo funciona el QR del día de hoy).",
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    alreadyCheckedIn: result.alreadyCheckedIn,
    checkedInAt: result.checkedInAt.toISOString(),
    attendanceDate: result.attendanceDate,
  });
}
