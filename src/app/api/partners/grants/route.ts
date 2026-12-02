import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentSession } from "@/modules/auth/session";
import { loadAuthorizationContext } from "@/modules/authorization/service";
import { resolveDefaultOrganizationId } from "@/modules/community/db-community";
import { issuePartnerGrant } from "@/modules/partners";
import { ApplicationError } from "@/shared/errors";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  partnerId: z.string().uuid(),
  scopes: z.array(z.string()).default([]),
  preview: z.boolean().optional(),
});

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session?.user.emailVerified) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const organizationId = await resolveDefaultOrganizationId();
    const authorization = await loadAuthorizationContext(session.user.id, organizationId);
    const grant = await issuePartnerGrant({
      partnerId: body.partnerId,
      userId: session.user.id,
      organizationId,
      roles: authorization.organizationRoles,
      requestedScopes: body.scopes,
      preview: body.preview,
    });
    return NextResponse.json(grant);
  } catch (error) {
    if (error instanceof ApplicationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json({ error: "Could not issue grant" }, { status: 500 });
  }
}
