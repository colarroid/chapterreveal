"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

// The service record (transcript lines and verses shown) is written to this
// browser first and sent to Supabase whenever the connection allows. Kept in
// localStorage, so an internet outage, a crashed tab or a reload loses
// nothing: whatever is waiting goes up as soon as the console is back online.
//
// Every row carries a key the database treats as unique (service_id + seq for
// transcript lines, client_id for verses), so sending one twice after a
// half-finished request is harmless.

type Table = "transcript_segments" | "verses_shown" | "songs_shown" | "song_detections" | "listening_gaps" | "sermon_point_events" | "auto_decisions" | "verse_searches";

interface Entry {
  table: Table | "services";
  row: Record<string, unknown>;
  /** For "services": update the row with this id instead of inserting. */
  id?: string;
  /** For "services": a service started with no internet, to create. */
  create?: boolean;
  /** Failed sends while online. */
  tries?: number;
  /**
   * A line this computer heard itself while the connection was down, said
   * then (ms since 1970): not sent yet, as the same moments are being heard
   * again by the better transcriber (settle).
   */
  heldAt?: number;
}

/** A line heard again once the connection was back. */
export interface Reheard {
  text: string;
  /** When it was said (ms since 1970). */
  at: number;
}

const STORAGE_KEY = "scripture.outbox";
const CONFLICT: Record<Table, string> = {
  transcript_segments: "service_id,seq",
  verses_shown: "client_id",
  songs_shown: "client_id",
  song_detections: "client_id",
  listening_gaps: "client_id",
  sermon_point_events: "client_id",
  auto_decisions: "client_id",
  verse_searches: "client_id",
};
const RETRY_MS = 5000;
// A row the database keeps refusing (its service was deleted, say) is
// dropped eventually so it can't hold up everything queued behind it.
// Offline attempts don't count: flush() skips them.
const MAX_TRIES = 30;

export class Outbox {
  private entries: Entry[] = [];
  private sending = false;
  private timer: ReturnType<typeof setInterval>;
  private onOnline = () => void this.flush();
  /** Called with how many records are waiting, whenever that changes. */
  onPending?: (count: number) => void;

  constructor(private supabase: SupabaseClient) {
    try {
      this.entries = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      // Held when the page went: the audio went with it, so these lines are the record.
      for (const e of this.entries) delete e.heldAt;
    } catch {
      this.entries = [];
    }
    window.addEventListener("online", this.onOnline);
    this.timer = setInterval(() => void this.flush(), RETRY_MS);
    // Anything left from an earlier session goes up straight away.
    void this.flush();
  }

  get pending(): number {
    return this.entries.filter((e) => e.heldAt === undefined).length;
  }

  add(table: Table, row: Record<string, unknown>) {
    this.entries.push({ table, row });
    this.save();
    void this.flush();
  }

  /** A transcript line kept here, not sent, until the moments around it are settled. `at`: when it was said. */
  hold(row: Record<string, unknown>, at: number) {
    this.entries.push({ table: "transcript_segments", row, heldAt: at });
    this.save();
  }

  /**
   * The held lines of a service said between `from` and `to`: sent as they
   * are (`lines` null: they weren't heard again), or with the words heard
   * again in their place. Those go under the held lines' own numbers, which
   * keep them where they were said: each by the held line nearest in time.
   * Returns false with nothing held there to put them in place of.
   */
  settle(serviceId: string, from: number, to: number, lines: Reheard[] | null): boolean {
    const held = this.entries.filter((e) => e.heldAt !== undefined && e.row.service_id === serviceId && e.heldAt >= from && e.heldAt <= to).sort((a, b) => Number(a.row.seq) - Number(b.row.seq));
    if (!held.length) return false;
    if (lines) {
      const words = new Map<Entry, Reheard[]>();
      let i = 0;
      for (const l of [...lines].sort((a, b) => a.at - b.at)) {
        while (i + 1 < held.length && Math.abs(held[i + 1].heldAt! - l.at) <= Math.abs(held[i].heldAt! - l.at)) i++;
        words.set(held[i], [...(words.get(held[i]) ?? []), l]);
      }
      const gone = new Set<Entry>();
      for (const e of held) {
        const w = words.get(e);
        if (!w) gone.add(e);
        else {
          const shift = w[0].at - e.heldAt!;
          const text = w.map((l) => l.text).join(" ");
          e.row = { ...e.row, text, start_ms: Math.max(0, Math.round(Number(e.row.start_ms) + shift)), end_ms: Math.max(0, Math.round(Number(e.row.start_ms) + shift + text.split(/\s+/).length * 350)) };
        }
      }
      this.entries = this.entries.filter((e) => !gone.has(e));
    }
    for (const e of held) delete e.heldAt;
    this.save();
    void this.flush();
    return true;
  }

  /** A service started with no internet: created once the connection allows, before its lines. */
  createService(row: Record<string, unknown> & { id: string }) {
    this.entries.push({ table: "services", id: row.id, row, create: true });
    this.save();
    void this.flush();
  }

  /** Marks a service ended (or updates it) once the connection allows. */
  updateService(id: string, patch: Record<string, unknown>) {
    this.entries.push({ table: "services", id, row: patch });
    this.save();
    void this.flush();
  }

  /** Sends everything waiting. Safe to call often; runs one batch at a time. */
  async flush(): Promise<void> {
    if (this.sending || this.pending === 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    this.sending = true;
    try {
      const batch = this.entries.filter((e) => e.heldAt === undefined);
      const failed: Entry[] = [];
      const fail = (e: Entry, code: string | undefined) => {
        // Only a refusal from the database itself (it carries a Postgres
        // error code) counts. "Connected to Wi-Fi but no internet" fails
        // with no code, and must never use up a row's tries.
        if (/^[0-9A-Z]{5}$/.test(code ?? "")) e.tries = (e.tries ?? 0) + 1;
        if ((e.tries ?? 0) < MAX_TRIES) failed.push(e);
      };
      const send = (table: Table, rows: Entry[]) =>
        this.supabase.from(table).upsert(
          rows.map((e) => e.row),
          { onConflict: CONFLICT[table], ignoreDuplicates: true },
        );
      // A service started offline first: its lines need it.
      for (const e of batch.filter((x) => x.table === "services" && x.create)) {
        const { error } = await this.supabase.from("services").upsert(e.row, { onConflict: "id", ignoreDuplicates: true });
        if (error) fail(e, error.code);
      }
      // Inserts first, so a service's last lines land before it is marked ended.
      for (const table of Object.keys(CONFLICT) as Table[]) {
        const rows = batch.filter((e) => e.table === table);
        if (!rows.length) continue;
        const { error } = await send(table, rows);
        if (!error) continue;
        console.warn(`Saving ${table} failed; will retry`, error.message);
        // The database refused the batch: one bad row (its service deleted,
        // say) must not hold back or use up the tries of the good ones, so
        // each goes on its own and only the refused one counts a try.
        if (/^[0-9A-Z]{5}$/.test(error.code ?? "") && rows.length > 1) {
          for (const e of rows) {
            const one = await send(table, [e]);
            if (one.error) fail(e, one.error.code);
          }
        } else {
          for (const e of rows) fail(e, error.code);
        }
      }
      for (const e of batch.filter((x) => x.table === "services" && !x.create)) {
        const { error } = await this.supabase.from("services").update(e.row).eq("id", e.id!);
        if (error) fail(e, error.code);
      }
      // Keep what failed plus anything added while we were sending.
      const done = new Set(batch.filter((e) => !failed.includes(e)));
      this.entries = this.entries.filter((e) => !done.has(e));
      this.save();
    } finally {
      this.sending = false;
    }
  }

  close() {
    clearInterval(this.timer);
    window.removeEventListener("online", this.onOnline);
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Storage full or blocked: entries still live in memory for this tab.
    }
    this.onPending?.(this.pending);
  }
}

let shared: Outbox | null = null;

/** One outbox per tab, shared by the transcript saver and the verse log. */
export function outbox(supabase: SupabaseClient): Outbox {
  if (!shared) shared = new Outbox(supabase);
  return shared;
}
