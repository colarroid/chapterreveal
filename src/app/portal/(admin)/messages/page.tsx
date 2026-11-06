import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { Messages, type SentMessage } from "./messages";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  const m = await requirePortalAdmin();
  const supabase = await supabaseServer();
  const count = { count: "exact", head: true } as const;
  const followers = () => supabase.from("church_followers").select("user_id", count).eq("church_id", m.churchId);
  const [{ data: sent }, { count: all }, { count: male }, { count: female }] = await Promise.all([
    supabase.from("church_messages").select("id, audience, title, body, created_at").eq("church_id", m.churchId).order("created_at", { ascending: false }).limit(100),
    followers(),
    followers().eq("gender", "male"),
    followers().eq("gender", "female"),
  ]);
  return <Messages churchId={m.churchId} userId={m.userId} sent={(sent ?? []) as SentMessage[]} counts={{ all: all ?? 0, male: male ?? 0, female: female ?? 0 }} />;
}
