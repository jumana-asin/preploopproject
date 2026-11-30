/**
 * =============================================================================
 *  OPEN ACCESS MODE — the app runs WITHOUT a login page
 * =============================================================================
 *
 * By request, PrepLoop opens straight into the dashboard. Every visitor is
 * served as the built-in workspace account (demo@preploop.ai) without needing
 * to sign in. There is no "development only" guard: this applies to every
 * environment, including deployed ones.
 *
 * Consequences to be aware of:
 *   - Anyone who can reach the URL can use the app and see the workspace data.
 *   - All visitors share ONE workspace (the demo account). Other registered
 *     accounts still exist in the database but are not reachable through the UI.
 *   - The admin console is available to every visitor.
 *
 * Restoring login (fully reversible, no code changes):
 *   set  REQUIRE_LOGIN=true  and restart. The original cookie-session auth
 *   (login, register, password reset, admin role checks) is still in place and
 *   takes over immediately.
 *
 * A genuine signed-in session, when present, always takes precedence over the
 * open-access identity, so logging in as another account still works.
 * =============================================================================
 */

/** Email of the seeded account served to visitors in open-access mode. */
export const DEV_BYPASS_EMAIL = "demo@preploop.ai";

/**
 * Open access is ON unless REQUIRE_LOGIN=true is set.
 * Kept free of imports so it is safe to call from the Edge middleware.
 */
export function isDevAuthBypassEnabled(): boolean {
  return process.env.REQUIRE_LOGIN !== "true";
}
