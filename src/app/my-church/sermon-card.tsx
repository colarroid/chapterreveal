import type { LucideIcon } from "lucide-react";
import Link from "next/link";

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

const when = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export function SermonCards({ sermons, showChurch }: { sermons: MemberSermon[]; showChurch: boolean }) {
  return (
    <ul className="mt-4 space-y-3">
      {sermons.map((s) => (
        <li key={s.id}>
          <Link href={`/my-church/${s.id}`} className="block rounded-xl border border-line-strong/60 p-4 transition hover:border-ink">
            <p className="text-sm text-muted">{when(s.preached_at)} · {s.service_name}</p>
            <p className="mt-1.5 text-[17px] leading-snug font-bold">{s.title}</p>
            <p className="mt-1 text-sm">{[s.preacher, showChurch ? s.church_name : null].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 line-clamp-2 text-sm leading-snug text-muted">{s.overview}</p>
          </Link>
        </li>
      ))}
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
