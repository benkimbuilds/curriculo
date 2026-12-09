import type { NextConfig } from "next";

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
        // App CSP (including dynamic partner frame-src from DB) is set in `src/proxy.ts`.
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
    ];
  },
};

export default nextConfig;
