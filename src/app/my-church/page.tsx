import { ChevronRight, ScrollText } from "lucide-react";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { LeaveChurch } from "./leave";

interface Row {
  id: string;
  church_id: string;
  church_name: string;
  title: string;
  preacher: string | null;
  overview: string;
  preached_at: string;
}

const when = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default async function MyChurchPage() {
  const supabase = await supabaseServer();
  const [{ data: sermons }, { data: churches }] = await Promise.all([supabase.rpc("member_sermons"), supabase.rpc("member_churches")]);
  const rows = (sermons ?? []) as Row[];
  const joined = (churches ?? []) as { id: string; name: string }[];

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-12">
      <h1 className="text-2xl font-bold">Sermons</h1>
      {joined.length > 0 && <p className="mt-1 text-sm text-muted">{joined.map((c) => c.name).join(", ")}</p>}

      {!joined.length ? (
        <Empty title="You haven't joined a church yet" line="Scan your church's QR code, or open the link it shared, to join." />
      ) : !rows.length ? (
        <Empty title="No sermons yet" line="Sermons appear here once your church has approved them." />
      ) : (
        <ul className="card mt-6 space-y-1 p-2">
          {rows.map((s) => (
            <li key={s.id}>
              <Link href={`/my-church/${s.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{s.title}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {when(s.preached_at)}
                    {s.preacher && ` · ${s.preacher}`}
                    {joined.length > 1 && ` · ${s.church_name}`}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-muted">{s.overview}</p>
                </div>
                <ChevronRight size={18} className="shrink-0 text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {joined.length > 0 && (
        <ul className="mt-10 space-y-1 text-sm text-muted">
          {joined.map((c) => (
            <li key={c.id}>
              <LeaveChurch churchId={c.id} name={c.name} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Empty({ title, line }: { title: string; line: string }) {
  return (
    <div className="mt-8 flex flex-col items-center card px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
        <ScrollText size={24} />
      </span>
      <p className="mt-4 font-bold">{title}</p>
      <p className="mt-0.5 text-sm leading-snug text-muted">{line}</p>
    </div>
  );
}
