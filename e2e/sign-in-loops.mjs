// Browser test: a dead sign-in must never turn into a flood of refreshes.
//
// On 15 November 2026 a projector window held a copy of a sign-in Supabase
// no longer had and sent it back over 4,000 times in 20 minutes, until
// Supabase blocked the church's address and nobody there could sign in.
//
// This starts the app against a fake Supabase (nothing real is touched),
// gives a real browser that dead sign-in as a cookie, keeps putting the
// cookie back the way a stale shared-domain copy kept coming back, breaks
// the live connection so it reconnects over and over, and counts the
// refreshes the browser sends:
//
//   - the projector page (/screen/…) must send none: it's never signed in;
//   - an ordinary page (the home page, through the guard in lib/supabase),
//     opened again and again, may send the dead token once, and then never
//     again.
//
// Run: npm run test:browser   (needs Playwright and its Chromium; about a minute)

import { spawn } from "node:child_process";
import http from "node:http";
import { createRequire } from "node:module";

// Playwright isn't one of the app's packages: use the one installed on the machine.
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  console.error("Playwright isn't installed here. npm i -D playwright && npx playwright install chromium");
  process.exit(1);
}

const APP_PORT = 3021;
const FAKE_PORT = 54399;
const SUPABASE = `http://127.0.0.1:${FAKE_PORT}`;
const APP = `http://127.0.0.1:${APP_PORT}`;
// @supabase/ssr names the cookie after the first label of Supabase's host.
const COOKIE = "sb-127-auth-token";
const WATCH_MS = 20_000;

const b64url = (s) => Buffer.from(s).toString("base64url");
const past = Math.floor(Date.now() / 1000) - 3600;
const accessToken = `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify({ sub: "00000000-0000-0000-0000-000000000001", exp: past, role: "authenticated" }))}.sig`;
const deadSession = {
  access_token: accessToken,
  token_type: "bearer",
  expires_in: 3600,
  expires_at: past,
  refresh_token: "dead-refresh-token",
  user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", email: "e2e@example.com" },
};
const cookie = { name: COOKIE, value: `base64-${b64url(JSON.stringify(deadSession))}`, url: APP };

// The fake Supabase the app's server side talks to (the browser's requests
// are answered by the page routes below, and counted there).
const fake = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify(body));
  };
  if (req.url.startsWith("/auth/v1/token")) return send(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
  if (req.url.startsWith("/auth/v1/.well-known/jwks.json")) return send(200, { keys: [] });
  if (req.url.startsWith("/auth/v1/user")) return send(401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
  send(200, []);
});

function startApp() {
  const app = spawn("npx", ["next", "dev", "-p", String(APP_PORT), "-H", "127.0.0.1"], {
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: SUPABASE, NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key", NEXT_PUBLIC_APP_HOST: "", NEXT_PUBLIC_COOKIE_DOMAIN: "", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  let log = "";
  app.stdout.on("data", (d) => (log += d));
  app.stderr.on("data", (d) => (log += d));
  return { app, log: () => log };
}

async function waitFor(url, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} didn't come up in ${ms / 1000} s`);
}

/**
 * Opens `path` with the dead sign-in, keeps it there, and counts refreshes
 * the browser sends. `reload`: open the page again every couple of seconds,
 * as a church reopening tabs and windows would.
 */
async function watch(browser, path, reload) {
  const context = await browser.newContext();
  const refreshes = [];
  await context.route(`${SUPABASE}/**`, async (route) => {
    const url = route.request().url();
    if (url.includes("/auth/v1/token") && url.includes("grant_type=refresh_token")) {
      refreshes.push(Date.now());
      return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" }) });
    }
    if (url.includes("/rpc/screen_state")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ payload: null }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  // The live connection never connects: it errors and reconnects, as on a bad network.
  await context.routeWebSocket(/\/realtime\//, (ws) => ws.close());
  // The server finds the sign-in dead and clears its cookie, but on 15
  // November a second copy on the shared domain survived that and came
  // back. Here the clearing never arrives, so the page's own code meets the
  // dead sign-in on every load, as it did then.
  // (Fetched with Node's fetch: Playwright's own would store the clearing in
  // the browser before it could be left out.)
  await context.route(`${APP}/**`, async (route) => {
    const req = route.request();
    if (req.url().includes("/_next/static/")) return route.continue();
    const res = await fetch(req.url(), { method: req.method(), headers: await req.allHeaders(), body: req.postDataBuffer() ?? undefined, redirect: "manual" });
    const headers = {};
    res.headers.forEach((v, k) => {
      if (k !== "set-cookie" && k !== "content-encoding" && k !== "content-length") headers[k] = v;
    });
    return route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
  });
  await context.addCookies([cookie]);
  const page = await context.newPage();
  await page.goto(`${APP}${path}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  const until = Date.now() + WATCH_MS;
  while (Date.now() < until) {
    // A stale copy that keeps coming back, as the shared-domain cookie did.
    await context.addCookies([cookie]);
    if (reload) await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(reload ? 3000 : 1000);
  }
  await context.close();
  return refreshes.length;
}

const checks = [
  { name: "projector page sends no refreshes", path: "/screen/e2e-token-123456", max: 0 },
  // The home page reads the sign-in on every load; reopened again and again, it sends the dead one once.
  { name: "a page reopened with a dead sign-in sends it at most once", path: "/", max: 1, reload: true },
];

let failed = 0;
const { app, log } = startApp();
fake.listen(FAKE_PORT, "127.0.0.1");
try {
  await waitFor(`${APP}/screen/warm-up-123456`, 180_000);
  // Compile both pages before timing anything.
  await waitFor(`${APP}/`, 180_000);
  // Pages served by the test call the fake Supabase on 127.0.0.1: Chrome's local-network checks would block that.
  const browser = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests"] });
  try {
    for (const c of checks) {
      const n = await watch(browser, c.path, c.reload);
      const ok = n <= c.max;
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} ${c.name}: ${n} refresh${n === 1 ? "" : "es"} in ${WATCH_MS / 1000} s (allowed ${c.max})`);
    }
  } finally {
    await browser.close();
  }
} catch (e) {
  failed++;
  console.error(e.message);
  console.error(log().slice(-3000));
} finally {
  fake.close();
  try {
    process.kill(-app.pid, "SIGTERM");
  } catch {}
}
process.exit(failed ? 1 : 0);
