import { ScrollText } from "lucide-react";
import Link from "next/link";
import { Chip } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { Empty, Tile } from "../ui";

export interface SermonRow {
  id: string;
  started_at: string;
  ended_at: string | null;
  summary?: { status: string; title: string; service_name: string };
}

function Status({ summary }: { summary: SermonRow["summary"] }) {
  if (!summary) return null;
  return summary.status === "published" ? <Chip tone="ok">Approved</Chip> : <Chip tone="warn">Waiting for approval</Chip>;
}

export function SermonRows({ rows }: { rows: SermonRow[] }) {
  if (!rows.length) {
    return (
      <div className="mt-10">
        <Empty icon={ScrollText} title="No sermons yet" line="They appear here after a service with a sermon ends. Test sessions stay in History." />
      </div>
    );
  }
  return (
    <ul className="card mt-10 p-3">
      {rows.map((s) => {
        const d = new Date(s.started_at);
        return (
          <li key={s.id}>
            <Link href={`/sermons/${s.id}`} className="flex items-center gap-4 rounded-md p-3 transition-colors hover:bg-surface">
              <Tile icon={ScrollText} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm leading-4 font-semibold">{d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                <p className="mt-1 truncate text-sm leading-[18px] text-muted">
                  {d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {formatDuration(s.started_at, s.ended_at)}
                  {s.summary && ` · ${s.summary.service_name} · ${s.summary.title}`}
                </p>
                {s.summary && (
                  <div className="mt-2 sm:hidden">
                    <Status summary={s.summary} />
                  </div>
                )}
              </div>
              <div className="hidden shrink-0 sm:block">
                <Status summary={s.summary} />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
