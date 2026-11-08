import { SITE_URL } from "./brand";

// The church's admin platform: church.reedark.com, served by this same app.
// proxy.ts sends that address's pages to app/portal.

const PREFIX = "church.";

export const isPortalHost = (host: string | null | undefined): boolean => !!host && host.toLowerCase().startsWith(PREFIX);

/** A page on the platform, for links from the console and emails. */
export function portalUrl(path = "/"): string {
  const site = new URL(SITE_URL);
  return `${site.protocol}//${PREFIX}${site.host}${path}`;
}

/** The platform's address beside a main site's host, and the other way round: works on localhost too. */
export const portalHostOf = (host: string): string => `${PREFIX}${host.replace(/^(www|app)\./i, "")}`;
export const mainHostOf = (host: string): string => host.slice(PREFIX.length);

/** A page's path on the platform's address, as the app knows it. */
export function portalPath(pathname: string): string {
  return pathname === "/" ? "/portal" : `/portal${pathname}`;
}

/** Pages of the main site asked for on the platform's address: they go to the main site. */
export const MAIN_SITE_ONLY = /^\/(signup|forgot-password|reset-password|terms|privacy|pricing|companion|c|scriptures|songs|slides|history|settings|onboarding)(\/|$)/;

/** What the platform's address serves as it is: APIs, sign-in links and files. */
export const PORTAL_PASSES = /^\/(api|auth)(\/|$)|\.[a-z0-9]+$/i;

/** Pages that moved from the main site to the platform. */
export const MOVED_TO_PORTAL = /^\/(sermons|members)(\/|$)/;
