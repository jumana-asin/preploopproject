import { NextResponse, type NextRequest } from "next/server";
import { isDevAuthBypassEnabled } from "@/lib/dev-auth-bypass";

const SESSION_COOKIE = "preploop_session";

/**
 * Edge guard for protected routes.
 *
 * It intentionally does ONE thing: send visitors without a session cookie to
 * /login, remembering where they were headed.
 *
 * It deliberately does NOT redirect /login -> /dashboard when a cookie exists.
 * A cookie can be present but stale/expired, and redirecting on presence alone
 * created an infinite /login <-> /dashboard loop (the server validates the
 * session, fails, sends the user to /login, and the edge would bounce them back).
 * The login page itself redirects genuinely signed-in users via `getCurrentUser`,
 * so authenticated visitors still never see the form.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  // OPEN ACCESS MODE (see src/lib/dev-auth-bypass.ts): the login page is not
  // used, so send anyone landing on the auth pages straight into the app.
  if (isDevAuthBypassEnabled() && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // With login required, visitors without a session cookie go to /login.
  if (pathname.startsWith("/dashboard") && !hasSession && !isDevAuthBypassEnabled()) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/register"],
};
