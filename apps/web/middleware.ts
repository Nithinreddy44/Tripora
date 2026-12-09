import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PREFIXES = [
  "/admin",
  "/bookings",
  "/my-bookings",
  "/checkout",
  "/dashboard",
  "/profile",
];

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requiresAuth = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!requiresAuth) {
    return NextResponse.next();
  }

  const hasSessionCookie =
    request.cookies.has("tripora_access") || request.cookies.has("tripora_refresh");

  if (!hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/bookings/:path*",
    "/my-bookings/:path*",
    "/checkout/:path*",
    "/dashboard/:path*",
    "/profile/:path*",
  ],
};
