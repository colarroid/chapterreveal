import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { collectServices } from "@/lib/summary/collect";
import { notASermon } from "@/lib/summary/sermon-check";
import { PageHead } from "../ui";
import { SermonRows, type SermonRow } from "./rows";
import { ApproveAll } from "./approve-all";

export const metadata = { title: "Sermons" };

// Real sermons only, newest first, by date and time: anything with a summary,
// and any service whose transcript passes the same check summaries do. Test
// sessions and sound checks stay in History. One row a sermon, however many
// parts it's in. Each opens to its summary, to check and approve.
export default async function SermonsPage() {
  const m = await requirePortalAdmin();
  const supabase = await supabaseServer();
  const [{ data: services }, { data: summaries }, { data: canApprove }] = await Promise.all([
    supabase
      .from("services")
      .select("id, started_at, ended_at")
      .eq("church_id", m.churchId)
      .not("ended_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(100),
    supabase.from("sermon_summaries").select("service_id, part_ids, status, title, service_name, preacher").eq("church_id", m.churchId).limit(200),
    supabase.rpc("can_approve_sermons", { p_church: m.churchId }),
  ]);
  // Approve all: every summary still waiting, and the names preached under before.
  const drafts = (summaries ?? []).filter((s) => s.status === "draft");
  const unnamed = drafts.filter((s) => !(s.preacher as string | null)?.trim()).length;
  const preachers = [...new Set((summaries ?? []).map((s) => ((s.preacher as string | null) ?? "").trim()).filter(Boolean))];
  const summaryOf = new Map((summaries ?? []).map((s) => [s.service_id as string, s]));
  const laterParts = new Set((summaries ?? []).flatMap((s) => s.part_ids as string[]));
  const oldest = services?.at(-1)?.started_at;
  const digests = oldest ? await collectServices(supabase, m.churchId, new Date(oldest), new Date()) : [];
  const said = new Map(digests.map((d) => [d.id, d.transcript]));
  const rows = (services ?? []).filter((s) => !laterParts.has(s.id) && (summaryOf.has(s.id) || !notASermon(said.get(s.id) ?? "")));

  return (
    <main className="portal-main">
      <PageHead title="Sermons" then="to check and approve." lead="After each service, its sermon is summarised here for your pastor to check and approve." />
      {canApprove === true && <ApproveAll waiting={drafts.length} unnamed={unnamed} preachers={preachers} />}
      <SermonRows rows={rows.map((s) => ({ ...s, summary: summaryOf.get(s.id) }) as SermonRow)} />
    </main>
  );
}
