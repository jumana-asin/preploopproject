/** Diagnoses why React hydration does not complete on a page. */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3810";
const PATH = process.env.PATHNAME ?? "/login";

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage();

const messages = [];
page.on("console", (m) => messages.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => messages.push(`[pageerror] ${e.name}: ${e.message}\n${e.stack ?? ""}`));
page.on("requestfailed", (r) => {
  if (!r.url().includes("_next/hmr")) messages.push(`[requestfailed] ${r.url()} :: ${r.failure()?.errorText}`);
});
page.on("response", (r) => {
  if (r.status() >= 400) messages.push(`[http ${r.status()}] ${r.request().method()} ${r.url()}`);
});

await page.goto(`${BASE}${PATH}`, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(12000);

const state = await page.evaluate(() => {
  const email = document.querySelector("#email");
  const button = document.querySelector('button[type="submit"]');
  const scripts = [...document.querySelectorAll("script[src]")].map((s) => s.src.split("/").pop());
  return {
    url: location.href,
    hasNext: typeof window.next,
    reactRoot: Boolean(document.getElementById("__next") || document.querySelector("[data-reactroot]")),
    emailFound: Boolean(email),
    emailValueTracker: Boolean(email?._valueTracker),
    buttonFound: Boolean(button),
    buttonDisabled: button?.disabled ?? null,
    readyState: document.readyState,
    scriptCount: scripts.length,
    firstScripts: scripts.slice(0, 6),
    turbopackLoaded: Boolean(window.TURBOPACK),
    nextF: Array.isArray(window.__next_f) ? window.__next_f.length : typeof window.__next_f,
  };
});

console.log("=== PAGE STATE ===");
console.log(JSON.stringify(state, null, 2));

console.log("\n=== CONSOLE / PAGE ERRORS (excluding HMR websocket) ===");
const interesting = messages.filter((m) => !/WebSocket|_next\/hmr|ERR_INVALID_HTTP_RESPONSE/.test(m));
if (interesting.length === 0) console.log("   none");
interesting.slice(0, 25).forEach((m) => console.log(`   ${m.slice(0, 500)}`));

console.log("\n=== RAW HMR ERRORS (count) ===");
console.log(`   ${messages.filter((m) => /WebSocket|_next\/hmr/.test(m)).length}`);

await browser.close();
process.exit(0);
