import { BookmarkSimple, CaretRight } from "@phosphor-icons/react/dist/ssr";
import type { LucideIcon } from "lucide-react";
import { Dots } from "@/components/ui";
import Link from "next/link";
import { LinkPending } from "./link-pending";

export interface MemberSermon {
  id: string;
  church_id: string;
  church_name: string;
  title: string;
  preacher: string | null;
  overview: string;
  preached_at: string;
  service_name: string;
}

/** How many people saved each sermon (member_sermon_saves, migration 0074), by its id. */
export type SaveCounts = Record<string, number>;

/** The members' app reads the counts this way, so a database without migration 0074 just shows none. */
export async function saveCounts(supabase: { rpc: (fn: string) => PromiseLike<{ data: unknown }> }): Promise<SaveCounts> {
  const { data } = await supabase.rpc("member_sermon_saves");
  return Object.fromEntries(((data ?? []) as { summary_id: string; saves: number }[]).map((r) => [r.summary_id, r.saves]));
}

/** "12", or nothing at all for a sermon nobody has saved. */
export function SaveCount({ n, className = "" }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`} aria-label={`Saved by ${n} ${n === 1 ? "person" : "people"}`}>
      <BookmarkSimple size={14} weight="fill" aria-hidden />
      {n.toLocaleString()}
    </span>
  );
}

// The sermons as cards: the date tile beside the title and who preached it,
// a taste of it across the card's full width, then the service, the day, how
// many saved it, and an arrow at the foot.
export function SermonCards({ sermons, showChurch, saves = {} }: { sermons: MemberSermon[]; showChurch: boolean; saves?: SaveCounts }) {
  return (
    <ul className="mt-4 space-y-3">
      {sermons.map((s) => {
        const at = new Date(s.preached_at);
        const by = [s.preacher, showChurch ? s.church_name : null].filter(Boolean).join(" · ");
        return (
          <li key={s.id}>
            <Link
              href={`/companion/${s.id}`}
              className="group flex flex-col rounded-2xl bg-bg p-4 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(0,0,0,0.05),0_14px_32px_rgba(0,0,0,0.07)] active:scale-[0.99]"
            >
              {/* The date and the title side by side. */}
              <span className="flex items-center gap-3.5">
                <span aria-hidden className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-surface">
                  <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{at.toLocaleDateString(undefined, { month: "short" })}</span>
                  <span className="text-[22px] leading-none font-bold">{at.getDate()}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[17px] leading-snug font-bold">{s.title}</span>
                  {by && <span className="mt-0.5 block truncate text-[13px] font-medium text-ink/70">{by}</span>}
                </span>
              </span>
              {/* A taste of it, the card's full width. */}
              <span className="mt-3 line-clamp-2 block text-sm leading-snug text-muted">{s.overview}</span>
              <span className="mt-3 flex items-center gap-2.5 text-xs">
                <span className="truncate rounded-full bg-surface px-2.5 py-1 font-medium text-ink/70">{s.service_name}</span>
                <span className="shrink-0 text-faint">{at.toLocaleDateString(undefined, { weekday: "long" })}</span>
                <SaveCount n={saves[s.id] ?? 0} className="shrink-0 font-semibold text-ink/70" />
                {/* The arrow turns into dots while the sermon opens. */}
                <span className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface text-ink/60 transition group-hover:bg-ink group-hover:text-bg">
                  <LinkPending pending={<Dots label="Opening" className="scale-75" />}>
                    <CaretRight size={14} weight="bold" aria-hidden className="transition group-hover:translate-x-px" />
                  </LinkPending>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Empty({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
  return (
    <div className="mt-4 flex flex-col items-center rounded-xl border border-line-strong/60 px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
        <Icon size={24} />
      </span>
      <p className="mt-4 font-bold">{title}</p>
      <p className="mt-0.5 text-sm leading-snug text-muted">{line}</p>
    </div>
  );
}
