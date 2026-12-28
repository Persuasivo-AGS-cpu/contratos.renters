import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com https://connect.facebook.net https://googleads.g.doubleclick.net`, // unsafe-eval solo lo necesita next dev
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://www.google-analytics.com https://www.facebook.com https://*.g.doubleclick.net https://www.google.com https://www.google.com.mx https://www.googleadservices.com https://ad.doubleclick.net",
      "font-src 'self'",
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://www.facebook.com https://*.g.doubleclick.net https://www.google.com https://www.google.com.mx https://*.googleadservices.com https://ad.doubleclick.net",
      "frame-src https://td.doubleclick.net",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // @sparticuz/chromium unpacks its binary from bin/ at runtime via fs, not
  // require(), so Next's automatic file tracing misses it — must list explicitly.
  outputFileTracingIncludes: {
    "/api/pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
  // Las preguntas frecuentes viven en www.renters.mx (una sola página con filtros).
  async redirects() {
    return [
      {
        source: "/preguntas-frecuentes",
        destination: "https://www.renters.mx/preguntas-frecuentes?tema=contratos",
        permanent: true,
      },
      {
        source: "/como-funciona",
        destination: "/#como",
        permanent: false, // pasar a true una semana después de verificar en producción
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
