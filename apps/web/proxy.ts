import { type NextRequest, NextResponse } from "next/server";

import { SIGNED_IN_COOKIES } from "@/lib/session";

// Requests to /api/* go on to the API (next.config.ts). The API counts some limits per
// visitor, and only trusts the visitor's address Vercel sends when the request carries this
// secret. Whatever a visitor sends in its place is replaced, or removed while it isn't set.
const PROXY_HEADER = "x-wearwise-proxy";

function forwardToApi(request: NextRequest) {
  const headers = new Headers(request.headers);
  const secret = process.env.WEB_PROXY_SECRET;
  if (secret) {
    headers.set(PROXY_HEADER, secret);
  } else {
    headers.delete(PROXY_HEADER);
  }
  return NextResponse.next({ request: { headers } });
}

// A quick first check before a logged-in page loads: without a sign-in cookie, go to log in
// and come back afterwards. The API checks the token itself on every request; this only saves
// loading a page that can't show anything.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return forwardToApi(request);
  }
  if (SIGNED_IN_COOKIES.some((name) => request.cookies.has(name))) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set(
    "next",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/home/:path*",
    "/wardrobe/:path*",
    "/outfits/:path*",
    "/worn/:path*",
    "/week/:path*",
    "/laundry/:path*",
    "/trips/:path*",
    "/insights/:path*",
    "/shopping/:path*",
    "/picks/:path*",
    "/guide/:path*",
    "/stylist/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
    "/admin/:path*",
  ],
};
