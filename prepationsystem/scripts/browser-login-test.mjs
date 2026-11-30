/**
 * Real-browser verification of the sign-in flow.
 *
 * Opens /login in Chromium, fills the form, clicks Sign In, and records the
 * console, network and URL behaviour so failures are observable rather than
 * inferred. Run with: node scripts/browser-login-test.mjs
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3700";
const EMAIL = process.env.TEST_EMAIL ?? "demo@preploop.ai";
const PASSWORD = process.env.TEST_PASSWORD ?? "demo1234";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const responses = [];

page.on("console", (message) => {
  if (message.type() === "error" || message.type() === "warning") {
    consoleErrors.push(`[${message.type()}] ${message.text()}`);
  }
});
page.on("pageerror", (error) => pageErrors.push(`${error.name}: ${error.message}`));
page.on("requestfailed", (request) => {
  failedRequests.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText}`);
});
page.on("response", (response) => {
  const path = new URL(response.url()).pathname;
  const isApi = path.startsWith("/api/");
  const isDashboardNav = path.startsWith("/dashboard");
  const isDoc = response.request().resourceType() === "document";
  const isRsc = Boolean(response.request().headers()["rsc"]);
  if (isApi || isDashboardNav || response.status() >= 400) {
    responses.push(
      `${response.status()} ${response.request().method()}${isRsc ? " rsc" : isDoc ? " doc" : ""} ${path}${new URL(response.url()).search}`,
    );
  }
});

console.log(`\n=== LOGIN PAGE (${BASE}/login) ===`);
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });

const urlBefore = page.url();
check("login page loads", urlBefore.includes("/login"), urlBefore);

// Hydration: is the client bundle attached and is the form interactive?
const hydrated = await page.evaluate(() => {
  const email = document.querySelector("#email");
  return {
    next: typeof window.next === "object" && window.next !== null,
    emailReadonly: email?.readOnly ?? null,
    hasReactEventHandlers: Boolean(email?._valueTracker),
  };
});
check("client hydration attached", hydrated.next, JSON.stringify(hydrated));

// Wait until React has hydrated and taken over the inputs. Clicking before this
// point exercises the native form fallback instead of the JS handler, which makes
// the test misleading (especially under `next dev`, where hydration is slower).
const hydratedOk = await page
  .waitForFunction(
    () => {
      const email = document.querySelector("#email");
      const button = document.querySelector('button[type="submit"]');
      return Boolean(email && email._valueTracker && button);
    },
    { timeout: 30000 },
  )
  .then(() => true)
  .catch(() => false);
check("React hydration complete before click", hydratedOk);
const handlerStyle = await page.evaluate(() => {
  const email = document.querySelector("#email");
  return email?._valueTracker ? "react-controlled" : "native";
});
console.log(`   input handler style: ${handlerStyle}`);

// Type into the fields the way a user does (dispatches React onChange).
await page.fill("#email", EMAIL);
await page.fill("#password", PASSWORD);
const typed = await page.inputValue("#email");
check("credentials typed into form", typed === EMAIL, typed);

const buttonBefore = await page.locator('button[type="submit"]').first().textContent();
console.log(`   button label before click: "${buttonBefore?.trim()}"`);

console.log("\n=== CLICK SIGN IN ===");
await Promise.all([
  page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {}),
  page.locator('button[type="submit"]').first().click(),
]);

// Give the navigation transition time to commit.
await page.waitForTimeout(3500);

const urlAfter = page.url();
console.log(`   URL before: ${urlBefore}`);
console.log(`   URL after : ${urlAfter}`);

const navigated = !urlAfter.includes("/login") && urlAfter.includes("/dashboard");
check("URL changed to dashboard route", navigated, urlAfter);

const buttonAfter = await page.locator('button[type="submit"]').first().textContent().catch(() => null);
console.log(`   button label after click: "${buttonAfter?.trim() ?? "(gone)"}"`);

const bodyText = await page.locator("body").innerText().catch(() => "");
const hasDashboardContent = /interview readiness|Readiness score|mock interviews/i.test(bodyText);
check("dashboard content actually rendered", hasDashboardContent);

const stillOnLogin = bodyText.includes("Welcome back") && urlAfter.includes("/login");
check("login page not left open", !stillOnLogin);
check(
  "no false 'blocked redirect' fallback shown",
  !bodyText.includes("blocked the automatic redirect"),
  bodyText.includes("blocked the automatic redirect") ? "fallback panel visible" : "clean",
);

console.log("\n=== NETWORK (api + >=400) ===");
responses.slice(0, 12).forEach((line) => console.log(`   ${line}`));
const loginCall = responses.find((line) => line.includes("/api/auth/login"));
check("login API called", Boolean(loginCall), loginCall ?? "no call captured");
const jsPath = Boolean(loginCall && loginCall.includes("200"));
const nativePath = Boolean(loginCall && loginCall.includes("303"));
check(
  "login used the JavaScript JSON path" + (nativePath ? " (or native fallback)" : ""),
  jsPath || nativePath,
  jsPath ? "JSON + router navigation" : nativePath ? "native form submit + 303" : "unknown",
);

const dashboardNavs = responses.filter((line) => line.includes("/dashboard"));
check(
  "dashboard route requested after login",
  dashboardNavs.length > 0,
  dashboardNavs.slice(0, 3).join(" | ") || "none",
);
console.log(`   navigation requests: ${dashboardNavs.length}`);

console.log("\n=== REFRESH (session persistence) ===");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1500);
const afterRefresh = page.url();
const refreshText = await page.locator("body").innerText().catch(() => "");
check("refresh keeps user on dashboard", afterRefresh.includes("/dashboard"), afterRefresh);
check("refresh still shows dashboard data", /interview readiness|Readiness score/i.test(refreshText));

console.log("\n=== LOGOUT ===");
const signOut = page.locator('button[aria-label="Sign out"]').first();
if (await signOut.count()) {
  await signOut.click();
  await page.waitForTimeout(3000);
  check("logout redirects to login", page.url().includes("/login"), page.url());
} else {
  check("logout button present", false, "aria-label=Sign out not found");
}

console.log("\n=== UNAUTHENTICATED GUARD ===");
const guarded = await context.request.get(`${BASE}/dashboard`, { maxRedirects: 0 });
check(
  "unauthenticated /dashboard redirects to /login",
  [307, 302, 301].includes(guarded.status()),
  `status ${guarded.status()} -> ${guarded.headers()["location"] ?? ""}`,
);

console.log("\n=== JAVASCRIPT ERRORS ===");
const relevantErrors = [...pageErrors, ...consoleErrors].filter(
  (line) => !/favicon|Download the React DevTools/i.test(line),
);
if (relevantErrors.length === 0) {
  console.log("   none");
  check("no JavaScript runtime errors", true);
} else {
  relevantErrors.slice(0, 8).forEach((line) => console.log(`   ${line}`));
  check("no JavaScript runtime errors", false, `${relevantErrors.length} captured`);
}
if (failedRequests.length) {
  console.log("   failed requests:");
  failedRequests.slice(0, 6).forEach((line) => console.log(`   ${line}`));
}

await browser.close();

const failures = results.filter((entry) => !entry.ok);
console.log(`\n=== SUMMARY: ${results.length - failures.length}/${results.length} passed ===`);
if (failures.length) {
  failures.forEach((entry) => console.log(`  FAILED: ${entry.name} — ${entry.detail}`));
  process.exit(1);
}
process.exit(0);
