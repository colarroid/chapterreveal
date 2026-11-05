import { notFound } from "next/navigation";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { SermonEditor, type Sermon } from "./editor";

export const metadata = { title: "Sermon" };

export default async function SermonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const [{ data: sermon }, { data: canApprove }, { data: names }] = await Promise.all([
    supabase
      .from("sermon_summaries")
      .select("id, service_id, status, title, preacher, overview, key_points, reflection_questions, scriptures, services(started_at)")
      .eq("id", id)
      .maybeSingle(),
    supabase.rpc("can_approve_sermons", { p_church: m.churchId }),
    supabase.from("sermon_summaries").select("preacher").eq("church_id", m.churchId).not("preacher", "is", null).order("updated_at", { ascending: false }).limit(200),
  ]);
  if (!sermon) notFound();

  const preachers = [...new Set((names ?? []).map((n) => (n.preacher as string).trim()).filter(Boolean))];
  const at = (sermon.services as unknown as { started_at: string } | null)?.started_at ?? null;
  return <SermonEditor sermon={sermon as unknown as Sermon} serviceAt={at} canApprove={canApprove === true} preachers={preachers} userId={m.userId} />;
}
