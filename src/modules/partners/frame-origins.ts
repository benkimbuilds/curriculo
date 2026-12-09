import "server-only";

import { listPartnerFrameOrigins } from "./repository";

const CACHE_TTL_MS = 30_000;

type FrameOriginCache = {
  origins: string[];
  expiresAt: number;
};

let cache: FrameOriginCache | null = null;

/** Cached partner iframe origins from DB for CSP `frame-src`. */
export async function getPartnerFrameOriginsCached(): Promise<string[]> {
  if (cache && cache.expiresAt > Date.now()) {
    return cache.origins;
  }
  const origins = await listPartnerFrameOrigins();
  cache = { origins, expiresAt: Date.now() + CACHE_TTL_MS };
  return origins;
}

export function buildPartnerFrameSrcDirective(origins: readonly string[]): string {
  const unique = [...new Set(origins.filter(Boolean))];
  return ["frame-src", "'self'", ...unique].join(" ");
}

export function buildAppContentSecurityPolicy(input: {
  frameOrigins: readonly string[];
  isDevelopment: boolean;
}): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'unsafe-inline'${input.isDevelopment ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self' https:",
    buildPartnerFrameSrcDirective(input.frameOrigins),
  ].join("; ");
}
