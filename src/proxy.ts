import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  buildAppContentSecurityPolicy,
  getPartnerFrameOriginsCached,
} from "@/modules/partners/frame-origins";

const SECURITY_HEADERS = {
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
} as const;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/partner-examples/")) {
    return NextResponse.next();
  }

  const frameOrigins = await getPartnerFrameOriginsCached();
  const response = NextResponse.next();
  response.headers.set(
    "Content-Security-Policy",
    buildAppContentSecurityPolicy({
      frameOrigins,
      isDevelopment: process.env.NODE_ENV === "development",
    }),
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("X-Frame-Options", "DENY");
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
