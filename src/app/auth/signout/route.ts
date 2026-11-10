import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_DOMAIN } from "@/lib/app-host";
import { supabaseServer } from "@/lib/supabase/server";

// Clears this browser's sign-in, then goes to the sign-in page. Used when a
// session outlives its account (deleted in Supabase): its token still checks
// out locally until it expires, but the account behind it is gone.
export async function GET(req: Request) {
  const supabase = await supabaseServer();
  // "local": just this browser. The account may no longer exist to sign out of.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  const res = NextResponse.redirect(new URL("/login", req.url));
  // Every copy of the sign-in goes, whichever address it was kept for: this
  // one alone, or the parent domain the addresses share. Signing out on
  // church.reedark.com left one behind and the person stayed signed in
  // (2026-11-10: three clicks, the same session each time).
  const names = (await cookies())
    .getAll()
    .map((c) => c.name)
    .filter((n) => n.startsWith("sb-"));
  for (const name of new Set(names)) {
    res.headers.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; SameSite=Lax; Secure`);
    if (COOKIE_DOMAIN) res.headers.append("Set-Cookie", `${name}=; Path=/; Domain=${COOKIE_DOMAIN}; Max-Age=0; SameSite=Lax; Secure`);
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}
