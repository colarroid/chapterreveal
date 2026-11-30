// The console's own address, app.reedark.com, served by this same app (see
// proxy.ts). Off until NEXT_PUBLIC_APP_HOST is set, once the address is
// added to the hosting: until then the console stays on the main site.
//
// One sign-in across the main site, the console and the church admin
// platform needs the session cookie on the parent domain:
// NEXT_PUBLIC_COOKIE_DOMAIN=.reedark.com. Set both together.

export const APP_HOST = process.env.NEXT_PUBLIC_APP_HOST?.trim().toLowerCase() || null;
export const COOKIE_DOMAIN = process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim() || undefined;

/** The console's pages, which live on its own address once it has one. */
export const CONSOLE_PATHS = /^\/(scriptures|songs|slides|history|settings|onboarding|dashboard)(\/|$)/;

/** What the console's address serves as it is: the console, signing in, APIs, output screens and files. Anything else is the main site's. */
export const APP_PASSES = /^\/(scriptures|songs|slides|history|settings|onboarding|dashboard|login|signup|forgot-password|reset-password|auth|api|screen)(\/|$)|\.[a-z0-9]+$/i;

/**
 * A link from the main site to a console or sign-in page: straight to the
 * console's address, so the browser isn't sent there by a redirect (Next's
 * links fetch a page ahead, and a fetch can't follow a redirect to another
 * address: it failed with a CORS error on the home page). Unchanged until
 * the console has its own address.
 */
export const onApp = (path: string, appHost: string | null = APP_HOST): string =>
  appHost && (CONSOLE_PATHS.test(path) || AUTH_PATHS.test(path)) ? `//${appHost}${path}` : path;

/**
 * A link from the console's address to a page of the main site (pricing,
 * the companion, terms): straight to the main site, for the same reason as
 * onApp. Unchanged until the console has its own address.
 */
export const onSite = (path: string, appHost: string | null = APP_HOST): string =>
  appHost && !APP_PASSES.test(path) ? `//${siteHostOf(appHost)}${path}` : path;

export const isAppHost = (host: string | null | undefined, appHost: string | null = APP_HOST): boolean => !!appHost && !!host && host.toLowerCase() === appHost;

/** The main site's host, from any of its addresses: app.reedark.com, church.reedark.com or www.reedark.com give reedark.com. */
export const siteHostOf = (host: string): string => host.replace(/^(app|church|www)\./i, "");

// ---- One sign-in page ---------------------------------------------------------
// Signing in happens on the console's address only (app.reedark.com/login):
// one page for password managers to remember, and one sign-in address for
// Google and email links. The main site's and the church platform's sign-in
// addresses send people there, and signing in brings them back.

/** The sign-in pages, which live on the console's address. */
export const AUTH_PATHS = /^\/(login|signup|forgot-password|reset-password)(\/|$)/;

/**
 * Where to go after signing in, if it's safe: a path on this address, or a
 * page on one of ReedArk's own addresses (the main site, the console, the
 * church platform). Anything else is ignored.
 */
export function safeReturn(raw: string | null | undefined, host: string): string | null {
  if (!raw) return null;
  // One leading slash, then anything but another slash or a backslash (browsers read "/\evil.com" as "//evil.com").
  if (/^\/(?![/\\])/.test(raw)) return raw;
  try {
    const u = new URL(raw);
    const site = siteHostOf(host.toLowerCase());
    const h = u.host.toLowerCase();
    const local = /^(.+\.)?localhost(:\d+)?$/.test(h);
    if (!(u.protocol === "https:" || (local && u.protocol === "http:"))) return null;
    return h === site || h.endsWith(`.${site}`) ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * The central sign-in page for a sign-in address elsewhere, keeping its
 * query (an invite, an email) and coming back to where it started: `next` on
 * that address, or the platform's home. `church`: from the church admin
 * platform, which says so on the page.
 */
export function centralSignIn(path: string, search: string, origin: string, appHost: string, church: boolean): string {
  const q = new URLSearchParams(search);
  const next = q.get("next");
  if (next && /^\/(?![/\\])/.test(next)) q.set("next", `${origin}${next}`);
  else if (next) q.delete("next");
  if (!q.get("next") && church) q.set("next", `${origin}/`);
  if (church && path === "/login") q.set("for", "church");
  const query = q.toString();
  return `${new URL(origin).protocol}//${appHost}${path}${query ? `?${query}` : ""}`;
}

// ---- One sign-in across the addresses ---------------------------------------

/** Set once a browser's sign-in has been moved onto the parent domain. */
export const SHARED_MARK = "rk-shared";

/**
 * Sign-ins from before the shared domain are cookies for one address only.
 * The first time, each is set again on the parent domain and the old one
 * removed; after that, only a stray old one (the same name twice) is
 * removed. Returns the cookie names to remove for this address alone, and
 * those to set again on the parent domain.
 */
export function hostOnlyFixes(cookieHeader: string, marked: boolean): { remove: string[]; reshare: string[] } {
  const names = cookieHeader
    .split(";")
    .map((part) => part.trim().split("=")[0])
    .filter((n) => n.startsWith("sb-"));
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const n of names) (seen.has(n) ? twice : seen).add(n);
  if (!seen.size) return { remove: [], reshare: [] };
  if (!marked) return { remove: [...seen], reshare: [...seen].filter((n) => !twice.has(n)) };
  return { remove: [...twice], reshare: [] };
}
