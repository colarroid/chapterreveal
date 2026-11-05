import { notFound } from "next/navigation";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { SermonEditor, type Sermon } from "./editor";

export const metadata = { title: "Sermon" };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Too little was said in a shorter one to be part of a sermon. */
const MIN_LINES = 10;

export default async function SermonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const [{ data: sermon }, { data: canApprove }, { data: names }] = await Promise.all([
    supabase
      .from("sermon_summaries")
      .select("id, service_id, part_ids, status, title, preacher, overview, key_points, reflection_questions, scriptures, edited_at, created_at, services(started_at)")
      .eq("id", id)
      .maybeSingle(),
    supabase.rpc("can_approve_sermons", { p_church: m.churchId }),
    supabase.from("sermon_summaries").select("preacher").eq("church_id", m.churchId).not("preacher", "is", null).order("updated_at", { ascending: false }).limit(200),
  ]);
  if (!sermon) notFound();

  const first = (sermon.services as unknown as { started_at: string } | null)?.started_at ?? null;
  const ids: string[] = [sermon.service_id, ...(sermon.part_ids as string[])];
  // Services around this one, to show its parts and offer the others to join.
  const around = new Date(first ?? sermon.created_at).getTime();
  const [{ data: nearby }, { data: others }] = await Promise.all([
    supabase
      .from("services")
      .select("id, started_at, ended_at, transcript_segments(count)")
      .eq("church_id", m.churchId)
      .gte("started_at", new Date(around - DAY_MS).toISOString())
      .lte("started_at", new Date(around + DAY_MS).toISOString())
      .not("ended_at", "is", null)
      .order("started_at"),
    supabase.from("sermon_summaries").select("service_id, part_ids").eq("church_id", m.churchId).eq("status", "published").neq("id", id),
  ]);
  const published = new Set((others ?? []).flatMap((o) => [o.service_id as string, ...(o.part_ids as string[])]));
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;
  const parts = (nearby ?? []).filter((s) => ids.includes(s.id)).map(({ id, started_at, ended_at }) => ({ id, started_at, ended_at }));
  const nearbyOthers = (nearby ?? []).filter((s) => !ids.includes(s.id) && !published.has(s.id) && lines(s) >= MIN_LINES).map(({ id, started_at, ended_at }) => ({ id, started_at, ended_at }));

  const preachers = [...new Set((names ?? []).map((n) => (n.preacher as string).trim()).filter(Boolean))];
  return <SermonEditor sermon={sermon as unknown as Sermon} serviceAt={first} parts={parts} nearby={nearbyOthers} canApprove={canApprove === true} preachers={preachers} userId={m.userId} />;
}
