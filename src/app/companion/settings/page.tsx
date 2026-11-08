import type { Gender } from "@/components/gender-picker";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { MemberSettings } from "./settings";

export const metadata = { title: "Settings" };

export default async function MemberSettingsPage() {
  const supabase = await supabaseServer();
  const user = await getSessionUser();
  const [{ data: profile }, { data: team }, { data: joined }] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("id", user?.id ?? "").maybeSingle(),
    supabase.from("church_members").select("church_id").eq("user_id", user?.id ?? "").maybeSingle(),
    supabase.from("church_followers").select("gender").eq("user_id", user?.id ?? "").limit(1),
  ]);
  // On its own, so a problem with this one can't take the page's other details with it.
  const { data: emails } = await supabase.from("church_followers").select("email_updates").eq("user_id", user?.id ?? "").limit(1);
  const { data: churches } = await supabase.rpc("member_churches");
  return (
    <MemberSettings
      userId={user?.id ?? ""}
      email={user?.email ?? ""}
      firstName={(profile?.first_name as string | undefined) ?? ""}
      lastName={(profile?.last_name as string | undefined) ?? ""}
      onTeam={!!team}
      gender={joined?.length ? ((joined[0].gender as Gender | null) ?? "") : null}
      emailUpdates={emails?.length ? (emails[0].email_updates as boolean) : null}
      churches={(churches ?? []) as { id: string; name: string }[]}
    />
  );
}
