import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { lessonPins } from "@/db/schema";
import { getCurrentSession } from "@/modules/auth/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Nota inválida" }, { status: 400 });
  }

  let body: { note?: unknown };
  try {
    body = (await request.json()) as { note?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const note = typeof body.note === "string" ? body.note.trim() || null : null;
  if (note && note.length > 500) {
    return NextResponse.json({ error: "La nota personal admite hasta 500 caracteres." }, { status: 400 });
  }

  const [updated] = await db
    .update(lessonPins)
    .set({ note })
    .where(and(eq(lessonPins.id, id), eq(lessonPins.userId, session.user.id)))
    .returning({
      id: lessonPins.id,
      quote: lessonPins.quote,
      note: lessonPins.note,
      createdAt: lessonPins.createdAt,
    });

  if (!updated) {
    return NextResponse.json({ error: "Nota no encontrada" }, { status: 404 });
  }

  return NextResponse.json({
    pin: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Nota inválida" }, { status: 400 });
  }

  await db
    .delete(lessonPins)
    .where(and(eq(lessonPins.id, id), eq(lessonPins.userId, session.user.id)));

  return NextResponse.json({ ok: true });
}
