import { NextResponse } from "next/server";

import { getTodayAttendanceDate, listRecentCheckIns } from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { requirePermission } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const organizationId = await resolveDefaultOrganizationId();
  await requirePermission(session.user.id, organizationId, "attendance:manage");

  const rows = await listRecentCheckIns(organizationId, 30);
  const header = "Fecha,Hora,Sucursal,Nombre,Correo";
  const lines = rows.map((row) =>
    [
      escapeCsv(row.attendanceDate),
      escapeCsv(timeFormatter.format(row.checkedInAt)),
      escapeCsv(row.branchName),
      escapeCsv(row.name),
      escapeCsv(row.email),
    ].join(","),
  );

  const csv = "\uFEFF" + [header, ...lines].join("\r\n");
  const filename = `asistencia-${getTodayAttendanceDate()}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
