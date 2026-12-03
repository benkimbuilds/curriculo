import { describe, expect, it } from "vitest";

import { signPartnerGrant, verifyPartnerGrant } from "./jwt";
import {
  assertHttpsEmbedUrl,
  isUrlAllowedForOrigins,
  parseOriginList,
  resolveEmbedTargetOrigin,
} from "./origins";
import { sanitizeScopes } from "./types";

describe("partner scopes", () => {
  it("maps legacy scopes and blocks personal data for minors", () => {
    expect(
      sanitizeScopes(
        ["profile.email", "learning.current_week", "hack.me", "profile.display_name"],
        true,
      ),
    ).toEqual(["curriculum_status"]);
  });

  it("keeps group scopes for adults and maps legacy aliases", () => {
    expect(sanitizeScopes(["profile.email", "learning.enrollment", "personal"], false)).toEqual([
      "personal",
    ]);
  });

  it("keeps empty grants empty", () => {
    expect(sanitizeScopes([], false)).toEqual([]);
    expect(sanitizeScopes(["personal"], true)).toEqual([]);
  });
});

describe("partner origins", () => {
  it("parses and dedupes https origins only", () => {
    expect(
      parseOriginList([
        "https://partner.example.com/app",
        "https://partner.example.com",
        "not-a-url",
        "http://partner.example.com",
        "https://localhost:5173",
        "https://other.example.com",
      ]),
    ).toEqual(["https://partner.example.com", "https://other.example.com"]);
  });

  it("validates iframe urls against allowlist", () => {
    const origins = ["https://partner.example.com"];
    expect(isUrlAllowedForOrigins("https://partner.example.com/embed", origins)).toBe(true);
    expect(isUrlAllowedForOrigins("https://evil.example.com/embed", origins)).toBe(false);
    expect(resolveEmbedTargetOrigin("https://partner.example.com/x", origins)).toBe(
      "https://partner.example.com",
    );
  });

  it("allows only public https embeds", () => {
    expect(assertHttpsEmbedUrl("https://partner.example.com")).toBe(true);
    expect(assertHttpsEmbedUrl("http://localhost:5173/app")).toBe(false);
    expect(assertHttpsEmbedUrl("https://localhost/app")).toBe(false);
    expect(assertHttpsEmbedUrl("http://partner.example.com")).toBe(false);
  });
});

describe("partner grant jwt", () => {
  const secret = "test-partner-grant-secret-32chars-min!!";

  it("signs and verifies grants", () => {
    const token = signPartnerGrant({
      partnerId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      jti: "33333333-3333-3333-3333-333333333333",
      scopes: ["curriculum_status"],
      ttlSeconds: 120,
      secret,
    });
    const claims = verifyPartnerGrant(token, { secret });
    expect(claims.aud).toBe("11111111-1111-1111-1111-111111111111");
    expect(claims.sub).toBe("22222222-2222-2222-2222-222222222222");
    expect(claims.scopes).toEqual(["curriculum_status"]);
  });

  it("rejects expired grants", () => {
    const token = signPartnerGrant({
      partnerId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      jti: "33333333-3333-3333-3333-333333333333",
      scopes: [],
      ttlSeconds: 1,
      secret,
    });
    expect(() =>
      verifyPartnerGrant(token, { secret, nowSeconds: Math.floor(Date.now() / 1000) + 10 }),
    ).toThrow(/expired/i);
  });

  it("rejects tampered signatures", () => {
    const token = signPartnerGrant({
      partnerId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      jti: "33333333-3333-3333-3333-333333333333",
      scopes: [],
      secret,
    });
    const tampered = `${token.slice(0, -4)}abcd`;
    expect(() => verifyPartnerGrant(tampered, { secret })).toThrow(/signature/i);
  });
});
