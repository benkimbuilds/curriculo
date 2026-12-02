import type { NextConfig } from "next";

function partnerFrameSrcDirective(): string {
  const configured = (process.env.PARTNER_FRAME_SRC_ORIGINS ?? "")
    .split(/[\s,]+/)
    .map((origin) => origin.trim())
    .filter(Boolean);
  const unique = [...new Set(configured)];
  return ["frame-src", "'self'", ...unique].join(" ");
}

const nextConfig: NextConfig = {
  images: {
    // Next 16 only allows listed qualities; unsupported `q` values return 400 in production.
    // Keep in sync with every next/image `quality` prop (PhotoArc uses 75).
    qualities: [75],
  },
  async headers() {
    const securityHeaders = [
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      {
        key: "Permissions-Policy",
        value: "camera=(), geolocation=(), microphone=()",
      },
      {
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      },
    ] as const;

    return [
      {
        // Demo partner pages must be embeddable in the Iquiti sandbox iframe.
        source: "/partner-examples/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'self' https://iquiti.mx",
              "object-src 'none'",
              "img-src 'self' data: https:",
              "font-src 'self' data:",
              "style-src 'self' 'unsafe-inline'",
              "script-src 'self' 'unsafe-inline'",
              "connect-src 'self' https:",
            ].join("; "),
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          ...securityHeaders,
        ],
      },
      {
        source: "/((?!partner-examples/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "object-src 'none'",
              "img-src 'self' data: https:",
              "font-src 'self' data:",
              "style-src 'self' 'unsafe-inline'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
              "worker-src 'self'",
              "manifest-src 'self'",
              "connect-src 'self' https:",
              partnerFrameSrcDirective(),
            ].join("; "),
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          ...securityHeaders,
        ],
      },
    ];
  },
};

export default nextConfig;
