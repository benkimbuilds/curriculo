import { NextResponse } from "next/server";

import { searchUsersForAttendance } from "@/modules/attendance/service";
import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { AuthorizationDeniedError } from "@/shared/errors";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";

  try {
    const organizationId = await resolveDefaultOrganizationId();
    const users = await searchUsersForAttendance(organizationId, session.user.id, query);
    return NextResponse.json({ users });
  } catch (error) {
    if (error instanceof AuthorizationDeniedError) {
      return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    }
    return NextResponse.json({ error: "No se pudo buscar usuarios" }, { status: 500 });
  }
}
