import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentSession } from "@/modules/auth/session";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { getConsentPreferencesForUser, revokeConsentForUser } from "@/modules/partners";
import { ApplicationError } from "@/shared/errors";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  partnerId: z.string().uuid(),
});

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session?.user.emailVerified) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const parsed = querySchema.safeParse({
    partnerId: new URL(request.url).searchParams.get("partnerId"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid partnerId" }, { status: 400 });
  }

  const row = await getConsentPreferencesForUser(parsed.data.partnerId, session.user.id);
  if (!row) {
    return NextResponse.json({ scopes: null });
  }

  return NextResponse.json({
    scopes: Array.isArray(row.scopes) ? row.scopes : [],
  });
}

export async function DELETE(request: Request) {
  const session = await getCurrentSession();
  if (!session?.user.emailVerified) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const parsed = querySchema.safeParse({
    partnerId: new URL(request.url).searchParams.get("partnerId"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid partnerId" }, { status: 400 });
  }

  try {
    const organizationId = await resolveDefaultOrganizationId();
    const result = await revokeConsentForUser({
      partnerId: parsed.data.partnerId,
      userId: session.user.id,
      organizationId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ApplicationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json({ error: "Could not revoke consent" }, { status: 500 });
  }
}
