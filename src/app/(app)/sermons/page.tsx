import { ChevronRight, ScrollText } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Sermons" };

/** Lines in the transcript: fewer than this is a sound check or a test, not a service. */
const MIN_LINES = 40;

// Every service with something said in it, newest first, by its date and time.
// Each opens to its summary, to check and approve.
export default async function SermonsPage() {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const [{ data: services }, { data: summaries }] = await Promise.all([
    supabase
      .from("services")
      .select("id, started_at, ended_at, transcript_segments(count)")
      .eq("church_id", m.churchId)
      .not("ended_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(100),
    supabase.from("sermon_summaries").select("service_id, part_ids, status, title").eq("church_id", m.churchId).limit(200),
  ]);
  const summaryOf = new Map((summaries ?? []).flatMap((s) => [s.service_id as string, ...(s.part_ids as string[])].map((id) => [id, s] as const)));
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;
  const rows = (services ?? []).filter((s) => lines(s) >= MIN_LINES);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">Sermons</h1>
      <p className="mt-1 text-sm text-muted">After each service, its sermon is summarised here for your pastor to check and approve.</p>

      {!rows.length ? (
        <div className="mt-8 flex flex-col items-center card px-6 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
            <ScrollText size={24} />
          </span>
          <p className="mt-4 font-bold">No services yet</p>
          <p className="mt-0.5 text-sm leading-snug text-muted">They appear here after the first one ends.</p>
        </div>
      ) : (
        <ul className="card mt-6 space-y-1 p-2">
          {rows.map((s) => {
            const summary = summaryOf.get(s.id);
            const d = new Date(s.started_at);
            return (
              <li key={s.id}>
                <Link href={`/sermons/${s.id}`} className="group flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                    <p className="truncate text-sm text-muted">
                      {d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {formatDuration(s.started_at, s.ended_at)}
                      {summary && ` · ${summary.title}`}
                    </p>
                  </div>
                  {summary?.status === "published" ? <Chip tone="ok">Approved</Chip> : summary ? <Chip tone="warn">Waiting for approval</Chip> : null}
                  <ChevronRight size={18} className="shrink-0 text-faint" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
