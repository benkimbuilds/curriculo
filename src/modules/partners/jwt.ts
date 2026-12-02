import { createHmac, timingSafeEqual } from "node:crypto";

import { getEnvironment } from "@/shared/env";
import type { PartnerScope } from "./types";

export type PartnerGrantClaims = {
  iss: "iquiti";
  aud: string;
  sub: string;
  jti: string;
  scopes: PartnerScope[];
  partnerId: string;
  iat: number;
  exp: number;
};

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

function signInput(header: string, payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
}

export function signPartnerGrant(input: {
  partnerId: string;
  userId: string;
  jti: string;
  scopes: readonly PartnerScope[];
  ttlSeconds?: number;
  secret?: string;
}): string {
  const env = getEnvironment();
  const ttl = input.ttlSeconds ?? env.PARTNER_GRANT_TTL_SECONDS;
  const secret = input.secret ?? env.PARTNER_GRANT_SECRET;
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims: PartnerGrantClaims = {
    iss: "iquiti",
    aud: input.partnerId,
    sub: input.userId,
    jti: input.jti,
    scopes: [...input.scopes],
    partnerId: input.partnerId,
    iat: now,
    exp: now + ttl,
  };
  const payload = base64UrlEncode(JSON.stringify(claims));
  const signature = signInput(header, payload, secret);
  return `${header}.${payload}.${signature}`;
}

export function verifyPartnerGrant(
  token: string,
  options?: { secret?: string; nowSeconds?: number },
): PartnerGrantClaims {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid grant token format");
  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) throw new Error("Invalid grant token format");

  const secret = options?.secret ?? getEnvironment().PARTNER_GRANT_SECRET;
  const expected = signInput(header, payload, secret);
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(signature);
  if (
    expectedBuffer.length !== actualBuffer.length ||
    !timingSafeEqual(expectedBuffer, actualBuffer)
  ) {
    throw new Error("Invalid grant token signature");
  }

  const claims = JSON.parse(base64UrlDecode(payload).toString("utf8")) as PartnerGrantClaims;
  if (claims.iss !== "iquiti") throw new Error("Invalid grant issuer");
  if (!claims.aud || !claims.sub || !claims.jti || !claims.partnerId) {
    throw new Error("Invalid grant claims");
  }
  const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (claims.exp <= now) throw new Error("Grant token expired");
  if (!Array.isArray(claims.scopes)) throw new Error("Invalid grant scopes");
  return claims;
}
