/**
 * Phase 3 acceptance test — the 10 required steps, using a REAL newly
 * registered user in a real browser.
 *
 * 1 register  2 sign in  3 auth succeeds  4 session created + persisted
 * 5 /dashboard  6 refresh  7 still authenticated  8 /dashboard/interviews
 * 9 log out   10 protected routes redirect to login
 *
 * Run with: node scripts/phase3-auth-test.mjs
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = `phase3.${Date.now()}@example.com`;
const PASSWORD = "phase3pass123";
const NAME = "Phase Three";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

// ---------- 1. REGISTER A NEW USER ----------
console.log("=== STEP 1: REGISTER A NEW USER ===");
const register = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: NAME, email: EMAIL, password: PASSWORD, targetRole: "Frontend Engineer" }),
});
check("registration succeeds", register.status === 201, `status ${register.status} ${await register.clone().text()}`);
const registered = await register.json().catch(() => ({}));
check("user created in backend", Boolean(registered.user?.id), registered.user?.email ?? "no user");
const setCookie = (register.headers.get("set-cookie") ?? "").replace(/preploop_session=[a-f0-9]+/, "preploop_session=<tok>");
check("registration issues a session cookie", setCookie.includes("preploop_session"), setCookie.slice(0, 120));

// ---------- BROWSER FLOW ----------
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

// ---------- 2. SIGN IN WITH VALID CREDENTIALS ----------
console.log("\n=== STEP 2: SIGN IN WITH VALID CREDENTIALS ===");
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", EMAIL);
await page.fill("#password", PASSWORD);
check("credentials entered", (await page.inputValue("#email")) === EMAIL);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(5000);

// ---------- 3. AUTHENTICATION SUCCEEDS ----------
console.log("\n=== STEP 3: AUTHENTICATION SUCCEEDS ===");
const afterLogin = page.url();
check("not stuck on the login page", !afterLogin.includes("/login"), afterLogin);
check("URL is the dashboard route", afterLogin.includes("/dashboard"), afterLogin);

// ---------- 4. SESSION CREATED AND PERSISTED ----------
console.log("\n=== STEP 4: SESSION CREATED AND PERSISTED ===");
const cookies = await context.cookies(BASE);
const session = cookies.find((c) => c.name === "preploop_session");
check("session cookie exists in the browser", Boolean(session));
check("cookie is httpOnly", session?.httpOnly === true);
check("cookie has a future expiry", Boolean(session?.expires && session.expires * 1000 > Date.now()), session ? new Date(session.expires * 1000).toISOString() : "");
const me = await fetch(`${BASE}/api/profile/sessions`, { headers: { cookie: `preploop_session=${session?.value}` } });
check("backend recognises the session", me.status === 200, `status ${me.status}`);
const body = await me.json().catch(() => ({}));
check("backend lists it as the current session", body.sessions?.some?.((s) => s.current) === true, `${body.sessions?.length ?? 0} session(s)`);

// ---------- 5. NAVIGATE TO /dashboard ----------
console.log("\n=== STEP 5: NAVIGATE TO /dashboard ===");
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const dashText = await page.locator("body").innerText();
check("dashboard renders", /interview readiness|Readiness score/i.test(dashText));
check("dashboard shows this user's name", dashText.includes(NAME), NAME);

// ---------- 6 + 7. REFRESH AND STAY AUTHENTICATED ----------
console.log("\n=== STEPS 6-7: REFRESH THE BROWSER ===");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const afterRefresh = page.url();
const refreshText = await page.locator("body").innerText();
check("still on /dashboard after refresh", afterRefresh.includes("/dashboard"), afterRefresh);
check("still authenticated after refresh", !refreshText.includes("Welcome back"));
check("dashboard data still visible", /interview readiness|Readiness score/i.test(refreshText));

// ---------- 8. OPEN /dashboard/interviews ----------
console.log("\n=== STEP 8: OPEN /dashboard/interviews ===");
await page.goto(`${BASE}/dashboard/interviews`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const interviewsUrl = page.url();
const interviewsText = await page.locator("body").innerText();
check("interviews route reachable", interviewsUrl.includes("/dashboard/interviews"), interviewsUrl);
check("interviews page content rendered", interviewsText.length > 400, `${interviewsText.length} chars`);

// ---------- 9. LOG OUT ----------
console.log("\n=== STEP 9: LOG OUT ===");
const signOut = page.locator('button[aria-label="Sign out"]').first();
check("logout control present", (await signOut.count()) > 0);
await signOut.click();
await page.waitForTimeout(4000);
const afterLogout = page.url();
check("logout returns to the login page", afterLogout.includes("/login"), afterLogout);
const cookiesAfter = await context.cookies(BASE);
check("session cookie removed on logout", !cookiesAfter.some((c) => c.name === "preploop_session"));

// ---------- 10. PROTECTED ROUTES REDIRECT TO LOGIN ----------
console.log("\n=== STEP 10: PROTECTED ROUTES REDIRECT TO LOGIN ===");
for (const route of ["/dashboard", "/dashboard/interviews", "/dashboard/admin", "/dashboard/progress"]) {
  const res = await context.request.get(`${BASE}${route}`, { maxRedirects: 0 });
  const ok = [301, 302, 307, 308].includes(res.status());
  const loc = res.headers()["location"] ?? "";
  check(`${route} redirects to login`, ok && loc.includes("/login"), `${res.status()} -> ${loc}`);
}

// ---------- EXPIRED-SESSION MESSAGING ----------
console.log("\n=== EXPIRED SESSION TELLS THE USER WHAT HAPPENED ===");
const bogus = await context.request.get(`${BASE}/login?error=session-expired`, { maxRedirects: 0 });
const html = await bogus.text();
check("session-expired notice is rendered", html.includes("Your session is no longer valid"));
check("notice explains the cause", html.includes("expired or was signed out elsewhere"));

console.log("\n=== JAVASCRIPT ERRORS ===");
if (errors.length === 0) { console.log("   none"); check("no JavaScript errors", true); }
else { errors.slice(0, 5).forEach((e) => console.log(`   ${e.slice(0, 200)}`)); check("no JavaScript errors", false, `${errors.length}`); }

await browser.close();

const failures = results.filter((r) => !r.ok);
console.log(`\n=== SUMMARY: ${results.length - failures.length}/${results.length} passed ===`);
failures.forEach((f) => console.log(`  FAILED: ${f.name} — ${f.detail}`));
process.exit(failures.length ? 1 : 0);
