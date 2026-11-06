import { notFound, redirect } from "next/navigation";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { collectServices } from "@/lib/summary/collect";
import { churchSummariesOff } from "@/lib/summary/sermon";
import { notASermon } from "@/lib/summary/sermon-check";
import { SermonView, type Sermon } from "./editor";

export const metadata = { title: "Sermon" };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Too little was said in a shorter one to be part of a sermon. */
const MIN_LINES = 10;

const SUMMARY = "id, service_id, part_ids, status, title, service_name, preacher, overview, key_points, reflection_questions, scriptures, edited_at";

// One service: everything that was said, and its summary, by the service's id.
// A reminder email links by the summary's id, which comes back here.
export default async function ServiceSermonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePortalAdmin();
  const supabase = await supabaseServer();
  const { data: service } = await supabase.from("services").select("id, started_at, ended_at").eq("id", id).eq("church_id", m.churchId).maybeSingle();
  if (!service) {
    const { data: byId } = await supabase.from("sermon_summaries").select("service_id").eq("id", id).maybeSingle();
    if (byId) redirect(`/sermons/${byId.service_id}`);
    notFound();
  }

  const around = new Date(service.started_at).getTime();
  const [{ data: covering }, { data: canApprove }, { data: names }, { data: nearby }, { data: published }] = await Promise.all([
    supabase.from("sermon_summaries").select(SUMMARY).or(`service_id.eq.${id},part_ids.cs.{${id}}`).maybeSingle(),
    supabase.rpc("can_approve_sermons", { p_church: m.churchId }),
    supabase.from("sermon_summaries").select("preacher").eq("church_id", m.churchId).not("preacher", "is", null).order("updated_at", { ascending: false }).limit(200),
    // Services around this one, to show its parts and offer the others to join.
    supabase
      .from("services")
      .select("id, started_at, ended_at, transcript_segments(count)")
      .eq("church_id", m.churchId)
      .gte("started_at", new Date(around - DAY_MS).toISOString())
      .lte("started_at", new Date(around + DAY_MS).toISOString())
      .not("ended_at", "is", null)
      .order("started_at"),
    supabase.from("sermon_summaries").select("service_id, part_ids").eq("church_id", m.churchId).eq("status", "published"),
  ]);
  const sermon = covering as unknown as Sermon | null;
  const ids = sermon ? [sermon.service_id, ...sermon.part_ids] : [id];
  const out = new Set((published ?? []).flatMap((p) => [p.service_id as string, ...(p.part_ids as string[])]));
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;

  const inOrder = [...(nearby ?? [])].filter((s) => ids.includes(s.id));
  const parts = await Promise.all(
    (inOrder.length ? inOrder : [service]).map(async (s) => {
      const started = new Date(s.started_at);
      const [digest] = await collectServices(supabase, m.churchId, started, new Date(started.getTime() + 1));
      return { id: s.id, started_at: s.started_at, ended_at: s.ended_at, transcript: digest?.transcript ?? "" };
    }),
  );
  const others = (nearby ?? []).filter((s) => !ids.includes(s.id) && !out.has(s.id) && lines(s) >= MIN_LINES).map(({ id, started_at, ended_at }) => ({ id, started_at, ended_at }));
  const preachers = [...new Set((names ?? []).map((n) => (n.preacher as string).trim()).filter(Boolean))];

  const off = await churchSummariesOff(supabase, m.churchId);

  return (
    <SermonView
      sermon={sermon}
      parts={parts}
      // No church without summaries is offered parts to join.
      nearby={off ? [] : others}
      // Said up front, with nothing sent to the AI.
      cantGenerate={off ?? notASermon(parts.map((p) => p.transcript).filter(Boolean).join("\n"))}
      canApprove={canApprove === true}
      preachers={preachers}
      userId={m.userId}
    />
  );
}
