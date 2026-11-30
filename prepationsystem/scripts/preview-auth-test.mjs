/**
 * End-to-end reproduction of the Arena preview environment:
 *
 *   host page   https://localhost:9443        (the Arena UI)
 *   app         https://127.0.0.1:3443        (our app behind a TLS-terminating proxy)
 *                                  └── proxies to http://127.0.0.1:3000
 *
 * Host and app are DIFFERENT sites, so the session cookie is a cross-site
 * (third-party) cookie inside the iframe — exactly the condition that made
 * every protected route bounce back to /login after a successful login.
 *
 * Run with: node scripts/preview-auth-test.mjs
 */
import { execFileSync } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const APP_UPSTREAM = "http://127.0.0.1:3000";
const APP_ORIGIN = "https://127.0.0.1:3443";
const HOST_ORIGIN = "https://localhost:9443";
const CERT_DIR = "/tmp/preploop-tls";

if (!existsSync(CERT_DIR)) mkdirSync(CERT_DIR, { recursive: true });
if (!existsSync(`${CERT_DIR}/cert.pem`)) {
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
    "-keyout", `${CERT_DIR}/key.pem`, "-out", `${CERT_DIR}/cert.pem`,
    "-subj", "/CN=localhost",
    "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
  ], { stdio: "ignore" });
}
const tls = { key: readFileSync(`${CERT_DIR}/key.pem`), cert: readFileSync(`${CERT_DIR}/cert.pem`) };

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

/** Reverse proxy that terminates TLS and forwards to the app, like the Arena edge. */
const proxy = createHttpsServer(tls, async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;

    const upstream = await fetch(`${APP_UPSTREAM}${req.url}`, {
      method: req.method,
      headers: {
        ...req.headers,
        host: new URL(APP_UPSTREAM).host,
        "x-forwarded-proto": "https",
        "x-forwarded-host": req.headers.host,
        connection: "close",
      },
      body: body && req.method !== "GET" && req.method !== "HEAD" ? body : undefined,
      redirect: "manual",
    });

    const headers = {};
    upstream.headers.forEach((value, key) => {
      if (key === "content-encoding" || key === "content-length" || key === "transfer-encoding") return;
      if (key === "set-cookie") return;
      headers[key] = value;
    });
    // undici folds multiple Set-Cookie values; surface them faithfully.
    const setCookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
    if (setCookies.length) headers["set-cookie"] = setCookies;
    res.writeHead(upstream.status, headers);
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(`proxy error: ${error.message}`);
  }
});

// SANDBOX=1 embeds the app the way a hardened host page would: an iframe whose
// sandbox omits `allow-cookies`, which blocks cookie writes/reads entirely.
const sandboxAttr = process.env.SANDBOX === "1" ? ' sandbox="allow-scripts allow-same-origin allow-forms allow-popups"' : "";
const hostPage = createHttpsServer(tls, (req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html><head><meta charset="utf-8"><title>Arena preview</title></head>
<body style="margin:0;background:#0b1020">
<iframe id="app" src="${APP_ORIGIN}/login" style="width:100%;height:100vh;border:0"${sandboxAttr}></iframe>
</body></html>`);
});

await new Promise((r) => proxy.listen(3443, "127.0.0.1", r));
await new Promise((r) => hostPage.listen(9443, "127.0.0.1", r));
console.log(`host : ${HOST_ORIGIN}\napp  : ${APP_ORIGIN}  (TLS proxy -> ${APP_UPSTREAM})`);
console.log(`iframe sandbox: ${sandboxAttr || "(none)"}\n`);

const block3p = process.env.BLOCK_3P === "1";
console.log(`third-party cookie blocking: ${block3p ? "ENABLED (strict / Safari-like)" : "stock Chrome (default)"}\n`);
const browser = await chromium.launch({
  args: block3p ? ["--no-sandbox", "--test-third-party-cookie-phaseout"] : ["--no-sandbox"],
});
const context = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await context.newPage();

const setCookies = [];
const sessionSent = [];
page.on("response", async (response) => {
  const all = await response.headersArray().catch(() => []);
  const raw = all.filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value).join("\n");
  if (raw.includes("preploop_session")) {
    setCookies.push(
      `${new URL(response.url()).pathname} :: ${raw.replace(/preploop_session=[a-f0-9]+/, "preploop_session=<tok>")}`,
    );
  }
});
page.on("request", async (request) => {
  const headers = await request.allHeaders().catch(() => ({}));
  const cookie = headers["cookie"] ?? "";
  if (cookie.includes("preploop_session")) {
    sessionSent.push(`${request.method()} ${new URL(request.url()).pathname}`);
  }
});

console.log("=== 1. OPEN THE PREVIEW (login page inside cross-site iframe) ===");
await page.goto(`${HOST_ORIGIN}/`, { waitUntil: "networkidle" });
const frame = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
check("login page loads inside the iframe", Boolean(frame));
if (frame) check("login form present", Boolean(await frame.locator("#email").count()));

console.log("\n=== 2. SIGN IN WITH VALID CREDENTIALS ===");
if (frame) {
  await frame.locator("#email").waitFor({ timeout: 30000 });
  await frame.locator("#email").fill("demo@preploop.ai");
  await frame.locator("#password").fill("demo1234");
  await frame.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(7000);
}
const afterLogin = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
const loginUrl = afterLogin ? afterLogin.url() : "(none)";
console.log(`   iframe URL: ${loginUrl}`);
check("reached the dashboard after login", loginUrl.includes("/dashboard"), loginUrl);

console.log("\n=== 3. COOKIE ATTRIBUTES SET BY THE SERVER ===");
if (setCookies.length === 0) console.log("   no session Set-Cookie captured");
setCookies.slice(0, 4).forEach((line) => console.log(`   ${line}`));
const setCookieLine = setCookies[0] ?? "";
check("cookie marked Secure", /;\s*Secure/i.test(setCookieLine));
check("cookie marked SameSite=None (cross-site iframe)", /samesite=none/i.test(setCookieLine));
check("cookie marked HttpOnly", /httponly/i.test(setCookieLine));

console.log("\n=== 4. SESSION COOKIE SENT BACK TO THE SERVER ===");
if (sessionSent.length === 0) console.log("   no request carried the session");
sessionSent.slice(0, 6).forEach((line) => console.log(`   ${line}`));
check("session cookie sent on requests", sessionSent.length > 0, `${sessionSent.length} request(s)`);

console.log("\n=== 5. PROTECTED ROUTES INSIDE THE IFRAME ===");
const openRoute = async (path) => {
  const f = page.frames().find((x) => x.url().includes("127.0.0.1:3443"));
  if (!f) return "(frame gone)";
  await f.evaluate((p) => { window.location.href = p; }, path).catch(() => {});
  await page.waitForTimeout(4500);
  const current = page.frames().find((x) => x.url().includes("127.0.0.1:3443"));
  return current ? current.url() : "(frame gone)";
};

const dashUrl = await openRoute("/dashboard");
check("/dashboard accessible", dashUrl.includes("/dashboard"), dashUrl);
const dashFrame = page.frames().find((f) => f.url().includes("/dashboard"));
const dashText = dashFrame ? await dashFrame.evaluate(() => document.body?.innerText ?? "").catch(() => "") : "";
check("dashboard content rendered", /interview readiness|Readiness score/i.test(dashText));

const interviewsUrl = await openRoute("/dashboard/interviews");
check("/dashboard/interviews accessible", interviewsUrl.includes("/dashboard/interviews"), interviewsUrl);
const interviewsFrame = page.frames().find((f) => f.url().includes("/dashboard/interviews"));
const interviewsText = interviewsFrame ? await interviewsFrame.evaluate(() => document.body?.innerText ?? "").catch(() => "") : "";
check("interviews page rendered", interviewsText.length > 200, `${interviewsText.length} chars`);

console.log("\n=== 6. BROWSER REFRESH (session persistence) ===");
const beforeRefresh = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
if (beforeRefresh) await beforeRefresh.evaluate(() => window.location.reload()).catch(() => {});
await page.waitForTimeout(6000);
const afterRefreshFrame = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
const refreshUrl = afterRefreshFrame ? afterRefreshFrame.url() : "(none)";
console.log(`   iframe URL after refresh: ${refreshUrl}`);
check("refresh keeps the user authenticated", refreshUrl.includes("/dashboard"), refreshUrl);

console.log("\n=== 7. LOG OUT ===");
const signedInFrame = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
if (signedInFrame) {
  const btn = signedInFrame.locator('button[aria-label="Sign out"]').first();
  if (await btn.count()) {
    await btn.click().catch(() => {});
    await page.waitForTimeout(4000);
  }
}
const afterLogout = page.frames().find((f) => f.url().includes("127.0.0.1:3443"));
const logoutUrl = afterLogout ? afterLogout.url() : "(none)";
check("logout returns to sign-in", logoutUrl.includes("/login"), logoutUrl);

console.log("\n=== 8. GUARD AFTER LOGOUT ===");
const guardUrl = await openRoute("/dashboard");
check("protected route requires sign-in after logout", guardUrl.includes("/login"), guardUrl);

await browser.close();
proxy.close();
hostPage.close();

const failures = results.filter((r) => !r.ok);
console.log(`\n=== SUMMARY: ${results.length - failures.length}/${results.length} passed ===`);
failures.forEach((f) => console.log(`  FAILED: ${f.name} — ${f.detail}`));
process.exit(failures.length ? 1 : 0);
