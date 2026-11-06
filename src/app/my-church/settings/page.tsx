import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { MemberSettings } from "./settings";

export const metadata = { title: "Settings" };

export default async function MemberSettingsPage() {
  const supabase = await supabaseServer();
  const user = await getSessionUser();
  const [{ data: profile }, { data: churches }, { data: team }] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("id", user?.id ?? "").maybeSingle(),
    supabase.rpc("member_churches"),
    supabase.from("church_members").select("church_id").eq("user_id", user?.id ?? "").maybeSingle(),
  ]);
  return (
    <MemberSettings
      userId={user?.id ?? ""}
      email={user?.email ?? ""}
      firstName={(profile?.first_name as string | undefined) ?? ""}
      lastName={(profile?.last_name as string | undefined) ?? ""}
      churches={(churches ?? []) as { id: string; name: string }[]}
      onTeam={!!team}
    />
  );
}
