import { ChevronRight, ScrollText } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { WriteSummary } from "./write-summary";

export const metadata = { title: "Sermons" };

/** Lines in the transcript: fewer than this is a sound check, not part of a sermon. */
const MIN_LINES = 10;

const when = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// The church's sermon summaries, those waiting for approval first, and recent
// services that have none (the browser closed before it could be asked for).
export default async function SermonsPage() {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const [{ data: summaries }, { data: services }] = await Promise.all([
    supabase
      .from("sermon_summaries")
      .select("id, service_id, part_ids, status, title, preacher, created_at, services(started_at)")
      .eq("church_id", m.churchId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("services").select("id, started_at, transcript_segments(count)").eq("church_id", m.churchId).not("ended_at", "is", null).order("started_at", { ascending: false }).limit(40),
  ]);
  const rows = (summaries ?? []).map((s) => ({ ...s, at: (s.services as unknown as { started_at: string } | null)?.started_at ?? s.created_at }));
  const has = new Set(rows.flatMap((s) => [s.service_id as string, ...(s.part_ids as string[])]));
  // Enough said to be a sermon or part of one; the check before writing has the last word.
  const lines = (s: { transcript_segments: unknown }) => (s.transcript_segments as { count: number }[])[0]?.count ?? 0;
  const missing = (services ?? []).filter((s) => !has.has(s.id) && lines(s) >= MIN_LINES);
  // Several on one day may be one sermon, stopped and started again.
  const byDay = new Map<string, typeof missing>();
  for (const s of missing) byDay.set(s.started_at.slice(0, 10), [...(byDay.get(s.started_at.slice(0, 10)) ?? []), s]);
  const days = [...byDay.values()];
  const waiting = rows.filter((s) => s.status === "draft");
  const published = rows.filter((s) => s.status === "published");

  const list = (items: typeof rows) => (
    <ul className="card mt-3 space-y-1 p-2">
      {items.map((s) => (
        <li key={s.id}>
          <Link href={`/sermons/${s.id}`} className="group flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-surface-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{s.title}</p>
              <p className="truncate text-sm text-muted">
                {when(s.at)}
                {s.preacher && ` · ${s.preacher}`}
              </p>
            </div>
            {s.status === "draft" ? <Chip tone="warn">Waiting for approval</Chip> : <Chip tone="ok">Approved</Chip>}
            <ChevronRight size={18} className="shrink-0 text-faint" />
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">Sermons</h1>
      <p className="mt-1 text-sm text-muted">After a service, the AI drafts a summary of the sermon. Nothing goes further until it&apos;s approved.</p>

      {!rows.length && !missing.length && (
        <div className="mt-8 flex flex-col items-center card px-6 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
            <ScrollText size={24} />
          </span>
          <p className="mt-4 font-bold">No sermon summaries yet</p>
          <p className="mt-0.5 text-sm leading-snug text-muted">The first one appears here after your next service ends.</p>
        </div>
      )}

      {!!waiting.length && (
        <section className="mt-8">
          <h2 className="font-bold">Waiting for approval</h2>
          {list(waiting)}
        </section>
      )}
      {!!published.length && (
        <section className="mt-8">
          <h2 className="font-bold">Approved</h2>
          {list(published)}
        </section>
      )}
      {!!missing.length && (
        <section className="mt-8">
          <h2 className="font-bold">Services without a summary</h2>
          <ul className="card mt-3 space-y-1 p-2">
            {days.map((day) => (
              <li key={day[0].id} className="rounded-xl px-3 py-2">
                <p className="truncate text-sm font-semibold">{when(day[0].started_at)}</p>
                <ul className="mt-1 space-y-1">
                  {day.map((s) => (
                    <li key={s.id} className="flex items-center justify-end gap-3">
                      <span className="min-w-0 flex-1 truncate text-sm text-muted">Started {new Date(s.started_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
                      <WriteSummary serviceIds={[s.id]} />
                    </li>
                  ))}
                </ul>
                {day.length > 1 && (
                  <div className="mt-2 flex items-center justify-end gap-3">
                    <WriteSummary serviceIds={day.map((s) => s.id).reverse()} label="Join these as one sermon" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
