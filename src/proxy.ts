import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPortalHost, MAIN_SITE_ONLY, mainHostOf, MOVED_TO_PORTAL, PORTAL_PASSES, portalHostOf, portalPath } from "@/lib/portal";

// Keeps the Supabase session cookie fresh on every page load, and serves the
// church's admin platform (church.reedark.com) from app/portal.
export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const path = request.nextUrl.pathname;
  const elsewhere = (toHost: string) => NextResponse.redirect(`${request.nextUrl.protocol}//${toHost}${path}${request.nextUrl.search}`);

  let inPortal: URL | null = null;
  if (isPortalHost(host)) {
    if (MAIN_SITE_ONLY.test(path)) return elsewhere(mainHostOf(host));
    if (!PORTAL_PASSES.test(path)) {
      inPortal = request.nextUrl.clone();
      inPortal.pathname = portalPath(path);
    }
  } else if (MOVED_TO_PORTAL.test(path)) {
    return elsewhere(portalHostOf(host));
  } else if (path === "/portal" || path.startsWith("/portal/")) {
    // Only ever reached through its own address.
    const page = path.slice("/portal".length) || "/";
    return NextResponse.redirect(`${request.nextUrl.protocol}//${portalHostOf(host)}${page}`);
  }

  const pass = () => (inPortal ? NextResponse.rewrite(inPortal, { request }) : NextResponse.next({ request }));
  let response = pass();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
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
  return response;
}

export const config = {
  // Skip static files, the Bible data, and the output screen (it has no login).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|bibles/|worklets/|screen/).*)"],
};
