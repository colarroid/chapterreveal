import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { APP_HOST, APP_PASSES, AUTH_PATHS, centralSignIn, CONSOLE_PATHS, COOKIE_DOMAIN, hostOnlyFixes, isAppHost, SHARED_MARK, siteHostOf } from "@/lib/app-host";
import { isPortalHost, MAIN_SITE_ONLY, mainHostOf, MOVED_TO_PORTAL, PORTAL_PASSES, portalHostOf, portalPath } from "@/lib/portal";

/** As long as Supabase keeps a sign-in: 400 days. */
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

// Keeps the Supabase session cookie fresh on every page load, serves the
// church's admin platform (church.reedark.com) from app/portal, and the
// console from its own address (app.reedark.com) once that's set up.
export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const path = request.nextUrl.pathname;
  const elsewhere = (toHost: string) => NextResponse.redirect(`${request.nextUrl.protocol}//${toHost}${path}${request.nextUrl.search}`);
  // Signing in is on the console's address only, coming back here after (lib/app-host.ts).
  const signIn = (church: boolean) => NextResponse.redirect(centralSignIn(path, request.nextUrl.search, `${request.nextUrl.protocol}//${host}`, APP_HOST!, church));

  let inPortal: URL | null = null;
  if (isAppHost(host)) {
    // The console's address: its home is Scriptures, and the website's pages are on the main site.
    if (path === "/") return NextResponse.redirect(`${request.nextUrl.protocol}//${host}/scriptures${request.nextUrl.search}`);
    if (MOVED_TO_PORTAL.test(path)) return elsewhere(portalHostOf(host));
    if (!APP_PASSES.test(path)) return elsewhere(siteHostOf(host));
  } else if (isPortalHost(host)) {
    if (APP_HOST && AUTH_PATHS.test(path)) return signIn(true);
    if (APP_HOST && CONSOLE_PATHS.test(path)) return elsewhere(APP_HOST);
    if (MAIN_SITE_ONLY.test(path)) return elsewhere(mainHostOf(host));
    if (!PORTAL_PASSES.test(path)) {
      inPortal = request.nextUrl.clone();
      inPortal.pathname = portalPath(path);
    }
  } else if (MOVED_TO_PORTAL.test(path)) {
    return elsewhere(portalHostOf(host));
  } else if (APP_HOST && AUTH_PATHS.test(path)) {
    return signIn(false);
  } else if (APP_HOST && CONSOLE_PATHS.test(path)) {
    return elsewhere(APP_HOST);
  } else if (path === "/portal" || path.startsWith("/portal/")) {
    // Only ever reached through its own address.
    const page = path.slice("/portal".length) || "/";
    return NextResponse.redirect(`${request.nextUrl.protocol}//${portalHostOf(host)}${page}`);
  }

  const pass = () => (inPortal ? NextResponse.rewrite(inPortal, { request }) : NextResponse.next({ request }));
  let response = pass();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : undefined,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = pass();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Verifies the JWT locally (ES256 keys) and refreshes it when it is close
  // to expiry. No round trip to Supabase Auth on a valid session.
  await supabase.auth.getClaims();
  if (COOKIE_DOMAIN) shareSignIn(request, response);
  return response;
}

/**
 * Moves a sign-in kept for one address onto the parent domain, so the main
 * site, the console and the church platform share it (lib/app-host.ts).
 * Last, as setting a cookie through Next rewrites the cookie headers.
 */
function shareSignIn(request: NextRequest, response: NextResponse) {
  const marked = request.cookies.has(SHARED_MARK);
  const { remove, reshare } = hostOnlyFixes(request.headers.get("cookie") ?? "", marked);
  if (!remove.length && marked) return;
  const shared = { domain: COOKIE_DOMAIN, path: "/", sameSite: "lax" as const, secure: true, maxAge: COOKIE_MAX_AGE };
  // A cookie Supabase just refreshed is already on the parent domain and newer.
  const setNow = new Set(response.cookies.getAll().map((c) => c.name));
  for (const name of reshare) {
    const value = request.cookies.get(name)?.value;
    if (value && !setNow.has(name)) response.cookies.set(name, value, shared);
  }
  response.cookies.set(SHARED_MARK, "1", shared);
  for (const name of remove) response.headers.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; SameSite=Lax; Secure`);
}

export const config = {
  // Skip static files, the Bible data, the verse matcher's and offline listening's models, and the output screen (it has no login).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|bibles/|worklets/|verse-match/|listen-offline/|screen/).*)"],
};
