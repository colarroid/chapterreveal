import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { MemberHome } from "./home";
import type { MemberSermon } from "./sermon-card";

export default async function MyChurchPage() {
  const supabase = await supabaseServer();
  const user = await getSessionUser();
  const [{ data: sermons }, { data: churches }, { data: profile }] = await Promise.all([
    supabase.rpc("member_sermons"),
    supabase.rpc("member_churches"),
    supabase.from("profiles").select("first_name").eq("id", user?.id ?? "").maybeSingle(),
  ]);
  return (
    <MemberHome
      firstName={(profile?.first_name as string | undefined)?.trim() ?? ""}
      churches={(churches ?? []) as { id: string; name: string }[]}
      sermons={(sermons ?? []) as MemberSermon[]}
    />
  );
}
