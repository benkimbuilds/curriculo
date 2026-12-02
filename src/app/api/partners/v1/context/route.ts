import { NextResponse } from "next/server";

import { fetchPartnerContextFromGrant } from "@/modules/partners";
import { ApplicationError } from "@/shared/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const context = await fetchPartnerContextFromGrant({
      authorizationHeader: request.headers.get("authorization"),
    });
    return NextResponse.json(context);
  } catch (error) {
    if (error instanceof ApplicationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json({ error: "Could not load context" }, { status: 500 });
  }
}
