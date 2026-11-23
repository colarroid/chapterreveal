import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { ForceLight } from "@/components/theme";
import { canSignUpFrom, DEFAULT_COUNTRY, knownCountry } from "@/lib/geo";
import { OnboardingForm } from "./form";

export const metadata = { title: "Your church", robots: { index: false, follow: false } };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const supabase = await supabaseServer();
  // The fast check above only reads the token in the cookie. Before creating
  // a church, ask Supabase whether the account still exists: a deleted
  // account's token stays valid for up to an hour.
  const { data: live, error } = await supabase.auth.getUser();
  if (error || !live.user) redirect("/auth/signout");
  const { data: member } = await supabase.from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (member) redirect("/scriptures");

  const { invite } = await searchParams;
  // Joined a church as a member, with no invite to its team: their sermons, not "create a church".
  if (!invite) {
    const { data: joined } = await supabase.from("church_followers").select("church_id").eq("user_id", user.id).limit(1);
    if (joined?.length) redirect("/companion");
    // Signed up from a church's link but never got as far as joining: back to it.
    const joining = live.user.user_metadata?.member_church;
    if (typeof joining === "string" && joining) redirect(`/c/${encodeURIComponent(joining)}`);
  }
  // Already asked to join a church (migration 0077; missing before it): waiting on its admins.
  const { data: asked } = await supabase.rpc("my_join_request");
  const pending = Array.isArray(asked) && asked[0] ? { churchId: asked[0].church_id as string, churchName: asked[0].church_name as string } : null;
  // The country chosen on sign up, or where the visitor is.
  const chosen = live.user.user_metadata?.country;
  const seen = knownCountry(typeof chosen === "string" && chosen ? chosen : (await headers()).get("x-vercel-ip-country"));
  // A new church starts in a country it can sign up from (lib/geo.ts SIGNUP_COUNTRIES).
  const country = canSignUpFrom(seen) ? seen : DEFAULT_COUNTRY;
  return (
    <>
      {/* The app is light only (LIGHT_ONLY in lib/theme-script.ts). */}
      <ForceLight />
      <OnboardingForm invite={invite ?? ""} country={country} pending={pending} />
    </>
  );
}
