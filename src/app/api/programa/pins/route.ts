import { NextResponse } from "next/server";

import { db } from "@/db";
import { lessonPins } from "@/db/schema";
import { getCurrentSession } from "@/modules/auth/session";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: { lessonId?: unknown; quote?: unknown; note?: unknown };
  try {
    body = (await request.json()) as { lessonId?: unknown; quote?: unknown; note?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const lessonId = typeof body.lessonId === "string" ? body.lessonId.trim() : "";
  const quote = typeof body.quote === "string" ? body.quote.replace(/\s+/g, " ").trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() || null : null;

  if (!lessonId || lessonId.length > 120) {
    return NextResponse.json({ error: "Lección inválida" }, { status: 400 });
  }
  if (quote.length < 3 || quote.length > 1000) {
    return NextResponse.json(
      { error: "Selecciona entre 3 y 1000 caracteres para fijar una nota." },
      { status: 400 },
    );
  }
  if (note && note.length > 500) {
    return NextResponse.json({ error: "La nota personal admite hasta 500 caracteres." }, { status: 400 });
  }

  const [created] = await db
    .insert(lessonPins)
    .values({
      userId: session.user.id,
      lessonId,
      quote,
      note,
    })
    .returning({
      id: lessonPins.id,
      quote: lessonPins.quote,
      note: lessonPins.note,
      createdAt: lessonPins.createdAt,
    });

  return NextResponse.json({
    pin: {
      ...created!,
      createdAt: created!.createdAt.toISOString(),
    },
  });
}
