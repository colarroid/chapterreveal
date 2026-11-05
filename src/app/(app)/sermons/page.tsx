import { ChevronRight, ScrollText } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { WriteSummary } from "./write-summary";

export const metadata = { title: "Sermons" };

const when = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// The church's sermon summaries, those waiting for approval first, and recent
// services that have none (the browser closed before it could be asked for).
export default async function SermonsPage() {
  const m = await requireMembership();
  const supabase = await supabaseServer();
  const [{ data: summaries }, { data: services }] = await Promise.all([
    supabase
      .from("sermon_summaries")
      .select("id, service_id, status, title, preacher, created_at, services(started_at)")
      .eq("church_id", m.churchId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("services").select("id, started_at, audio_seconds").eq("church_id", m.churchId).not("ended_at", "is", null).order("started_at", { ascending: false }).limit(20),
  ]);
  const rows = (summaries ?? []).map((s) => ({ ...s, at: (s.services as unknown as { started_at: string } | null)?.started_at ?? s.created_at }));
  const has = new Set(rows.map((s) => s.service_id));
  const missing = (services ?? []).filter((s) => !has.has(s.id) && (s.audio_seconds ?? 0) >= 600);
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
            {missing.map((s) => (
              <li key={s.id} className="flex items-center gap-4 rounded-xl px-3 py-2">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{when(s.started_at)}</p>
                <WriteSummary serviceId={s.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
