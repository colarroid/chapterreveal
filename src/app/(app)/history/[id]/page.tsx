import { ArrowLeft, BookOpen, Clock, ListOrdered, Music } from "lucide-react";
import Link from "next/link";
import { PendingIcon } from "@/components/pending";
import { Chip } from "@/components/ui";
import { notFound } from "next/navigation";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { formatDuration } from "@/lib/format";
import { DetectionCheck } from "./detection-check";
import { ExportButton } from "./export";
import { ScriptureCheck } from "./scripture-check";
import { getTranslations } from "@/lib/scripture/translations-server";

export const metadata = { title: "Service" };

interface Shown {
  id: number;
  label: string;
  translation: string;
  source: string;
  segment_seq: number | null;
  char_start: number | null;
  char_end: number | null;
  shown_at: string;
  /** Auto only: spoken to sent to the screens (migration 0062). */
  to_screen_ms?: number | null;
}

/** A stretch of the service nothing was heard (migration 0062). */
interface Gap {
  id: number;
  started_at: string;
  ended_at: string;
  reason: "connection" | "restarted" | "poor_sound";
}

/** What happened to a sermon point, from the console's log (migration 0079). */
interface PointEvent {
  id: number;
  at: string;
  kind: "heard" | "titled" | "shown" | "edited" | "added" | "dismissed" | "taken_back";
  label: string;
  strong: boolean | null;
  heard: string | null;
  title: string | null;
  sure: boolean | null;
  why: string | null;
  how: string | null;
}

interface PointRow {
  key: number;
  at: string;
  label: string;
  heard: string;
  /** The AI's title. */
  title: string | null;
  /** The operator's, when they changed it. */
  edited: string | null;
  sure: boolean;
  why: string | null;
  shown: string | null;
  dismissed: boolean;
}

/** One row per point heard, in order: its title, and what was done with it. */
function pointRows(events: PointEvent[]): PointRow[] {
  const rows: PointRow[] = [];
  const by = new Map<string, PointRow>();
  for (const e of events) {
    if (e.kind === "heard") {
      const row: PointRow = { key: e.id, at: e.at, label: e.label, heard: e.heard ?? "", title: null, edited: null, sure: false, why: null, shown: null, dismissed: false };
      rows.push(row);
      by.set(e.label, row);
      continue;
    }
    // Added by the operator: a row of its own, its words as they typed them.
    if (e.kind === "added") {
      const row: PointRow = { key: e.id, at: e.at, label: e.label, heard: "Added by the operator", title: null, edited: e.title, sure: true, why: null, shown: null, dismissed: false };
      rows.push(row);
      by.set(e.label, row);
      continue;
    }
    // Renamed ("Step 4" to "Point 4", why "was Step 4"): the same row, under its new label from here on.
    const renamed = e.kind === "edited" && e.why?.startsWith("was ") ? e.why.slice(4) : null;
    // A run-through's card is "Points 1–3": its first point's row ("Point 1").
    const row = (renamed && by.get(renamed)) || by.get(e.label) || by.get(e.label.replace(/^(\S+?)s (\d+)–\d+$/, "$1 $2"));
    if (!row) continue;
    if (renamed) {
      row.label = e.label;
      by.set(e.label, row);
    }
    if (e.kind === "titled") {
      row.title = e.title;
      row.sure = !!e.sure;
      row.why = e.why;
    } else if (e.kind === "edited") row.edited = e.title;
    else if (e.kind === "shown") row.shown ??= e.how === "auto" ? "went up by itself" : e.how === "live_on" ? "went up with Live" : "shown by the operator";
    else row.dismissed = true;
  }
  return rows;
}


export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership();
  // For the scripture check: the KJV wherever the church's copy is stored.
  const kjv = (await getTranslations()).find((t) => t.id === "kjv");
  const supabase = await supabaseServer();

  const [{ data: service }, { data: segments }, { data: shown }, { data: songs }, { count: detections }, { data: gaps }, { data: pointEvents }] = await Promise.all([
    supabase.from("services").select("id, started_at, ended_at").eq("id", id).maybeSingle(),
    supabase.from("transcript_segments").select("seq, start_ms, text").eq("service_id", id).order("seq").limit(5000),
    // "*": the speech-to-screen time (to_screen_ms) is there from migration 0062.
    supabase.from("verses_shown").select("*").eq("service_id", id).order("shown_at"),
    // Before migrations 0024 and 0027 these tables are missing: no songs, no check.
    // "*": how each song came up (source) is there from migration 0061.
    supabase.from("songs_shown").select("*").eq("service_id", id).order("shown_at"),
    supabase.from("song_detections").select("id", { count: "exact", head: true }).eq("service_id", id).eq("kind", "heard"),
    // Before migration 0062 the table is missing: no gaps shown.
    supabase.from("listening_gaps").select("id, started_at, ended_at, reason").eq("service_id", id).order("started_at"),
    // Before migration 0079 the table is missing: no points shown.
    supabase.from("sermon_point_events").select("id, at, kind, label, strong, heard, title, sure, why, how").eq("service_id", id).order("at").order("id").limit(1000),
  ]);
  const points = pointRows((pointEvents ?? []) as PointEvent[]);
  if (!service) notFound();

  // Where each shown verse was spoken, by segment.
  const marks = new Map<number, Shown[]>();
  for (const v of (shown ?? []) as Shown[]) {
    if (v.segment_seq == null || v.char_start == null || v.char_end == null) continue;
    marks.set(v.segment_seq, [...(marks.get(v.segment_seq) ?? []), v]);
  }

  const started = new Date(service.started_at);
  const clock = (ms: number) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Link href="/history" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink active:scale-95">
        <PendingIcon>
          <ArrowLeft size={16} />
        </PendingIcon>{" "}
        History
      </Link>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-lg font-medium tracking-[-0.02em]">
            {started.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Chip>
              <Clock size={13} /> {started.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {formatDuration(service.started_at, service.ended_at)}
            </Chip>
            <Chip tone={shown?.length ? "ok" : "neutral"}>
              <BookOpen size={13} /> {shown?.length ?? 0} verses shown
            </Chip>
          </div>
        </div>
        <div className="ml-auto">
          <ExportButton
            filename={`service-${service.started_at.slice(0, 10)}.txt`}
            segments={(segments ?? []).map((s) => ({ at: clock(s.start_ms), text: s.text }))}
            verses={((shown ?? []) as Shown[]).map((v) => ({ at: new Date(v.shown_at).toLocaleTimeString(), label: `${v.label} (${v.translation.toUpperCase()})` }))}
          />
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="card p-5">
          <h2 className="font-bold">Transcript</h2>
          {!segments?.length ? (
            <p className="mt-3 text-muted">No transcript was saved for this service.</p>
          ) : (
            <div className="mt-4 space-y-2.5 leading-relaxed">
              {segments.map((s) => (
                <p key={s.seq} className="grid grid-cols-[4.5rem_1fr] gap-3">
                  <span className="pt-0.5 font-mono text-xs text-faint tabular-nums">{clock(s.start_ms)}</span>
                  <span>
                    <Marked text={s.text} marks={marks.get(s.seq) ?? []} />
                  </span>
                </p>
              ))}
            </div>
          )}
        </section>
        <aside className="h-fit card p-5 lg:sticky lg:top-4">
          <h2 className="font-bold">Verses shown</h2>
          <ol className="mt-4 space-y-3 text-sm">
            {((shown ?? []) as Shown[]).map((v) => (
              <li key={v.id} className="flex items-baseline gap-3">
                <span className="w-14 shrink-0 font-mono text-xs text-faint tabular-nums">
                  {new Date(v.shown_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                </span>
                <span className="min-w-0">
                  <span className="font-bold">{v.label}</span>{" "}
                  <span className="text-faint">
                    {v.source === "search" ? "searched" : v.source === "step" ? "stepped" : typeof v.to_screen_ms === "number" ? `${(v.to_screen_ms / 1000).toFixed(1)} s` : ""}
                  </span>
                </span>
              </li>
            ))}
            {!shown?.length && <li className="text-muted">None.</li>}
          </ol>
          {/* Each point the preacher numbered: the AI's title, the operator's edit, and whether it went up. */}
          {!!points.length && (
            <>
              <h2 className="mt-6 flex items-center gap-2 font-bold">
                <ListOrdered size={15} className="text-muted" /> Sermon points
              </h2>
              <ol className="mt-3 space-y-3 text-sm">
                {points.map((p) => (
                  <li key={p.key} className="flex items-baseline gap-3">
                    <span className="w-14 shrink-0 font-mono text-xs text-faint tabular-nums">
                      {new Date(p.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                    </span>
                    <span className="min-w-0">
                      <span className="font-bold">{p.label}</span>
                      {(p.edited ?? p.title) && <> · {p.edited ?? p.title}</>}
                      {p.edited && p.title && p.edited !== p.title && <span className="block text-xs text-faint">AI wrote: {p.title}</span>}
                      <span className="block text-xs text-faint">
                        {[
                          p.shown ?? (p.dismissed ? "dismissed" : "not shown"),
                          p.edited && "edited",
                          !p.title && (p.why ?? "no title"),
                          p.title && !p.sure && "AI wasn't sure",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {m.role === "admin" && p.heard && (
                        <details className="mt-1 text-xs text-muted">
                          <summary className="cursor-pointer text-faint">Heard</summary>
                          <p className="mt-1">{p.heard}</p>
                        </details>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {/* When nothing was being heard, and why. */}
          {!!gaps?.length && (
            <>
              <h2 className="mt-6 font-bold">Listening problems</h2>
              <ol className="mt-3 space-y-2 text-sm">
                {(gaps as Gap[]).map((g) => {
                  const at = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
                  const mins = Math.max(1, Math.round((new Date(g.ended_at).getTime() - new Date(g.started_at).getTime()) / 60_000));
                  return (
                    <li key={g.id} className="flex items-baseline gap-3">
                      <span className="w-14 shrink-0 font-mono text-xs text-faint tabular-nums">{at(g.started_at)}</span>
                      <span className="min-w-0">
                        <span className="font-bold">{mins} min</span>{" "}
                        <span className="text-faint">{g.reason === "connection" ? "connection lost" : g.reason === "poor_sound" ? "sound low or hard to hear" : "service ended, then started again"}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {!!shown?.length && !!segments?.length && m.role === "admin" && kjv && <ScriptureCheck serviceId={service.id} startedAt={service.started_at} kjv={kjv} />}
          {!!songs?.length && (
            <>
              <h2 className="mt-6 flex items-center gap-2 font-bold">
                <Music size={15} className="text-muted" /> Songs sung
              </h2>
              <ol className="mt-3 space-y-2 text-sm">
                {songs.map((s) => (
                  <li key={s.id} className="flex items-baseline gap-3">
                    <span className="w-14 shrink-0 font-mono text-xs text-faint tabular-nums">
                      {new Date(s.shown_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                    </span>
                    <span className="min-w-0 font-bold">{s.title}</span>
                    <span className="text-faint">{s.source === "auto" ? "followed" : s.source === "suggestion" ? "suggested" : s.source === "operator" ? "picked" : ""}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {!!detections && m.role === "admin" && (
            <DetectionCheck serviceId={service.id} churchId={m.churchId} titles={Object.fromEntries((songs ?? []).filter((s) => s.song_id).map((s) => [s.song_id, s.title]))} />
          )}
        </aside>
      </div>
    </main>
  );
}

function Marked({ text, marks }: { text: string; marks: Shown[] }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  const seen = new Set<string>();
  for (const m of [...marks].sort((a, b) => a.char_start! - b.char_start!)) {
    const key = `${m.char_start}-${m.char_end}`;
    if (seen.has(key) || m.char_start! < at) continue;
    seen.add(key);
    parts.push(text.slice(at, m.char_start!));
    parts.push(
      <mark key={key} title={`Shown: ${m.label}`} className="rounded bg-accent-fill/20 px-0.5 font-semibold text-accent">
        {text.slice(m.char_start!, m.char_end!)}
      </mark>,
    );
    at = m.char_end!;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}
