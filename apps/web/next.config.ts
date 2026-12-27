import type { NextConfig } from "next";

import { contentSecurityPolicy } from "./lib/csp";

// The browser only talks to this app. Requests to /api/* are forwarded to the backend, so the
// session cookie (M1) stays first-party and no CORS setup is needed.
// Locally and in CI the backend is on localhost. On Vercel (which sets VERCEL during builds) a
// missing BACKEND_URL would quietly point the live site at localhost, so the build stops instead.
const backendUrl =
  process.env.BACKEND_URL ??
  (process.env.VERCEL ? undefined : "http://localhost:8000");

if (!backendUrl) {
  throw new Error(
    "BACKEND_URL is not set. Set it to the backend's address; on Vercel, under Project Settings > Environment Variables.",
  );
}

const dev = process.env.NODE_ENV === "development";

// The browser may call the backend directly only to wake it (lib/api/waking.ts).
const contentSecurityPolicyValue = contentSecurityPolicy({
  dev,
  wakeUrl: process.env.NEXT_PUBLIC_BACKEND_WAKE_URL || undefined,
});

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicyValue },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  // Workspace packages are TypeScript source, compiled with this app.
  transpilePackages: ["@wearwise/api-client", "@wearwise/tokens"],
  cacheComponents: true,
  experimental: {
    // Requests to /api/* pass through proxy.ts, which keeps at most this much of a body. It
    // sits above the API's own highest upload limit (MAX_UPLOAD_MB, at most 25), so the API
    // decides what's too large and says so clearly.
    proxyClientMaxBodySize: "26mb",
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    // Links to these pages carry a token, so not even their address goes to another site. A
    // later entry overrides an earlier one with the same header.
    const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/reset-password", headers: noReferrer },
      { source: "/confirm-email", headers: noReferrer },
    ];
  },
  // The site's address until D77. Links in old emails and installed apps still use it, so every
  // path goes on to the same one here; the browser keeps what follows a #, such as a token.
  // Except mail apps' one-click unsubscribe, which must not be redirected (RFC 8058): the old
  // address still answers that itself.
  async redirects() {
    return [
      {
        source: "/:path((?!api/v1/email/unsubscribe/one-click$).*)",
        has: [{ type: "host", value: "wearwise-rouge.vercel.app" }],
        destination: "https://wearwiseweb.me/:path",
        // 307, which browsers don't remember, so the move can be undone.
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl.replace(/\/+$/, "")}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
