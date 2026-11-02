import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// Where email links land: signup confirmation and password reset. Handles
// both the PKCE `code` form and the `token_hash` form, so it works whichever
// Supabase email template is in use.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const rawNext = url.searchParams.get("next") ?? "/scriptures";
  // Only ever redirect within this site: one leading slash, then anything
  // but another slash or a backslash (browsers read "/\evil.com" as "//evil.com").
  const next = /^\/(?![/\\])/.test(rawNext) ? rawNext : "/scriptures";
  const supabase = await supabaseServer();

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  return NextResponse.redirect(new URL(ok ? next : "/login?link=expired", url.origin));
}
