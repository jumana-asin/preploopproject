/**
 * Reproduces the Arena preview architecture: a host page on a DIFFERENT origin
 * embedding the app in an iframe, with third-party cookies blocked (the default
 * in modern Chrome/Safari).
 *
 * This is the scenario where a cookie-only session silently disappears:
 *   login succeeds (API 200) -> Set-Cookie rejected as third-party
 *   -> /dashboard sees no session -> redirects back to /login
 *
 * Run with: node scripts/crosssite-auth-test.mjs
 */
import { createServer } from "node:http";
import { chromium } from "playwright";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3000";
const APP_HOST = new URL(APP).host;
const HOST_ORIGIN = "http://localhost:9999";

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Arena host</title></head>
<body style="margin:0;background:#111">
<iframe id="app" src="${APP}/login" style="width:100%;height:100vh;border:0"></iframe>
</body></html>`;

const host = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});
await new Promise((resolve) => host.listen(9999, "127.0.0.1", resolve));
console.log(`host page: ${HOST_ORIGIN}  embedding  ${APP}\n`);

// BLOCK_3P=1 enables strict third-party-cookie blocking (Safari-like).
// Default runs with stock Chrome behaviour, where SameSite=None cookies work
// inside cross-site iframes.
const block3p = process.env.BLOCK_3P === "1";
const browser = await chromium.launch({
  args: block3p
    ? ["--no-sandbox", "--test-third-party-cookie-phaseout"]
    : ["--no-sandbox"],
});
console.log(`third-party cookie blocking: ${block3p ? "ENABLED (strict)" : "stock Chrome (default)"}\n`);
const context = await browser.newContext();
const page = await context.newPage();

const setCookies = [];
const requests = [];
page.on("response", async (response) => {
  const sc = response.headers()["set-cookie"];
  if (sc) setCookies.push(`${response.status()} ${new URL(response.url()).pathname} :: ${sc.split("\n")[0]}`);
});
page.on("request", (request) => {
  const cookie = request.headers()["cookie"];
  if (cookie) requests.push(`${request.method()} ${new URL(request.url()).pathname} :: cookie=${cookie.slice(0, 60)}`);
});

await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
const frame = page.frameLocator("#app");

console.log("=== THIRD-PARTY COOKIE STATE BEFORE LOGIN ===");
const before = await page.evaluate(async (app) => {
  const probe = document.getElementById("app");
  return {
    hostCookies: document.cookie || "(none)",
    iframeCanSetCookie: (() => {
      try {
        probe.contentDocument.cookie = "probe=1; path=/";
        return probe.contentDocument.cookie.includes("probe=1");
      } catch {
        return "blocked (cross-origin)";
      }
    })(),
  };
}, APP);
console.log(JSON.stringify(before, null, 2));

console.log("\n=== LOGIN INSIDE THE IFRAME ===");
await frame.locator("#email").waitFor({ timeout: 20000 });
await frame.locator("#email").fill("demo@preploop.ai");
await frame.locator("#password").fill("demo1234");
await frame.locator('button[type="submit"]').first().click();
await page.waitForTimeout(7000);

// Cross-origin: read the URL through Playwright's frame handle, not the host DOM.
const appFrame = page.frames().find((f) => f.url().includes(APP_HOST) && f.parentFrame());
const urlInside = appFrame ? appFrame.url() : "(frame not found)";
console.log(`   iframe URL after login: ${urlInside}`);
const reachedDashboard = urlInside.includes("/dashboard");
console.log(`${reachedDashboard ? "PASS" : "FAIL"}  iframe reached /dashboard`);

console.log("\n=== Set-Cookie HEADERS OBSERVED ===");
if (setCookies.length === 0) console.log("   none observed");
setCookies.slice(0, 6).forEach((line) => console.log(`   ${line}`));

console.log("\n=== COOKIE ACTUALLY SENT ON REQUESTS ===");
if (requests.length === 0) console.log("   no request carried a cookie");
requests.slice(0, 8).forEach((line) => console.log(`   ${line}`));

const sessionSent = requests.some((line) => line.includes("preploop_session"));
console.log(`${sessionSent ? "PASS" : "FAIL"}  session cookie sent to the server`);

console.log("\n=== MANUAL /dashboard INSIDE IFRAME ===");
const frame2 = page.frames().find((f) => f.url().includes(APP_HOST) && f.parentFrame());
if (frame2) await frame2.evaluate(() => { window.location.href = "/dashboard"; }).catch(() => {});
await page.waitForTimeout(5000);
const appFrame2 = page.frames().find((f) => f.url().includes(APP_HOST) && f.parentFrame());
const finalUrl = appFrame2 ? appFrame2.url() : "(gone)";
const bodyText = appFrame2 ? await appFrame2.evaluate(() => document.body?.innerText ?? "").catch(() => "") : "";
console.log(`   iframe URL: ${finalUrl}`);
console.log(`${finalUrl.includes("/dashboard") ? "PASS" : "FAIL"}  protected route accessible inside iframe`);
console.log(`${/interview readiness|Readiness score/i.test(bodyText) ? "PASS" : "FAIL"}  dashboard content rendered`);
if (finalUrl.includes("/login")) console.log("   -> bounced back to /login: session not recognised");

await browser.close();
host.close();
console.log("\n=== DONE ===");
process.exit(0);
