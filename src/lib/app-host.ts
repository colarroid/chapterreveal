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

export const isAppHost = (host: string | null | undefined, appHost: string | null = APP_HOST): boolean => !!appHost && !!host && host.toLowerCase() === appHost;

/** The main site's host, from any of its addresses: app.reedark.com, church.reedark.com or www.reedark.com give reedark.com. */
export const siteHostOf = (host: string): string => host.replace(/^(app|church|www)\./i, "");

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
