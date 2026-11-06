import { ScrollText } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { Greeting } from "./greeting";

interface Row {
  id: string;
  church_id: string;
  church_name: string;
  title: string;
  preacher: string | null;
  overview: string;
  preached_at: string;
}

const when = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

// A member's home, laid out like a jobs app's: a tinted greeting across the
// top, then the sermons as bordered cards, newest first.
export default async function MyChurchPage() {
  const supabase = await supabaseServer();
  const user = await getSessionUser();
  const [{ data: sermons }, { data: churches }, { data: profile }, { data: team }] = await Promise.all([
    supabase.rpc("member_sermons"),
    supabase.rpc("member_churches"),
    supabase.from("profiles").select("first_name").eq("id", user?.id ?? "").maybeSingle(),
    supabase.from("church_members").select("church_id").eq("user_id", user?.id ?? "").maybeSingle(),
  ]);
  const rows = (sermons ?? []) as Row[];
  const joined = (churches ?? []) as { id: string; name: string }[];
  const church = joined.length === 1 ? joined[0].name : "your church";

  return (
    <>
      <header className="border-b border-accent-fill/30 bg-accent-fill/10 px-4 pt-4 pb-6">
        <div className="mx-auto w-full max-w-2xl">
          <Logo href="/my-church" variant="header" className="h-[20.4px]" />
          <h1 className="mt-6 text-2xl font-bold">
            <Greeting name={(profile?.first_name as string | undefined)?.trim() ?? ""} />
          </h1>
          <p className="mt-1 text-[15px] leading-snug">{joined.length ? `Here's what's been preached at ${church}.` : "Join your church to read its sermons."}</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-10">
        <h2 className="text-xl font-bold">Sermons</h2>

        {!joined.length ? (
          <Empty title="You haven't joined a church yet" line="Scan your church's QR code, or open the link it shared, to join." />
        ) : !rows.length ? (
          <Empty title="No sermons yet" line="Sermons appear here once your church has approved them." />
        ) : (
          <ul className="mt-4 space-y-3">
            {rows.map((s) => (
              <li key={s.id}>
                <Link href={`/my-church/${s.id}`} className="block rounded-xl border border-line-strong/60 p-4 transition hover:border-ink">
                  <p className="text-sm text-muted">{when(s.preached_at)}</p>
                  <p className="mt-1.5 text-[17px] leading-snug font-bold">{s.title}</p>
                  <p className="mt-1 text-sm">{[s.preacher, joined.length > 1 ? s.church_name : null].filter(Boolean).join(" · ")}</p>
                  <p className="mt-2 line-clamp-2 text-sm leading-snug text-muted">{s.overview}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <nav className="mt-10 flex gap-4 text-sm text-muted">
          {team && (
            <a href="/scriptures" className="underline underline-offset-4 hover:text-ink">
              Console
            </a>
          )}
          <a href="/auth/signout" className="underline underline-offset-4 hover:text-ink">
            Sign out
          </a>
        </nav>
      </main>
    </>
  );
}

function Empty({ title, line }: { title: string; line: string }) {
  return (
    <div className="mt-4 flex flex-col items-center rounded-xl border border-line-strong/60 px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
        <ScrollText size={24} />
      </span>
      <p className="mt-4 font-bold">{title}</p>
      <p className="mt-0.5 text-sm leading-snug text-muted">{line}</p>
    </div>
  );
}
