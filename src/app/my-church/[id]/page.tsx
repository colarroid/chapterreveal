import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { SaveButton } from "../save-button";

interface Sermon {
  church_name: string;
  title: string;
  preacher: string | null;
  overview: string;
  key_points: string[];
  reflection_questions: string[];
  scriptures: { label: string; translation: string; text?: string | null; credit?: string | null }[];
  preached_at: string;
  service_name: string;
}

// One approved sermon, for someone who joined its church (the database gives it
// to no one else: member_sermon, migration 0066). Laid out like an event page:
// back at the top, a rounded picture, a big title, the when and where, a rule,
// then the sections.
export default async function MemberSermonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const [{ data }, { data: saved }, user] = await Promise.all([
    supabase.rpc("member_sermon", { p_id: id }),
    supabase.from("saved_sermons").select("summary_id").eq("summary_id", id).maybeSingle(),
    getSessionUser(),
  ]);
  const sermon = (data as Sermon[] | null)?.[0];
  if (!sermon) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-12">
      <Link href="/my-church" aria-label="Back to sermons" className="-ml-1.5 inline-grid h-10 w-10 place-items-center rounded-full transition hover:bg-surface-2">
        <ChevronLeft size={24} />
      </Link>

      {/* Sermons have no picture of their own yet: the mark on the brand's dark green. */}
      <div aria-hidden className="mt-3 grid h-[104px] w-[168px] place-items-center rounded-2xl bg-[#06371d]">
        <BrandLogo mark className="h-9" />
      </div>

      <h1 className="mt-5 text-[28px] leading-tight font-bold">{sermon.title}</h1>
      <div className="mt-2 text-[15px] leading-snug text-muted">
        <p>{new Date(sermon.preached_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {sermon.service_name}</p>
        <p>
          at <span className="font-semibold">{sermon.church_name}</span>
          {sermon.preacher && (
            <>
              {" "}
              with <span className="font-semibold">{sermon.preacher}</span>
            </>
          )}
        </p>
      </div>

      {user && <SaveButton summaryId={id} userId={user.id} saved={!!saved} />}

      <hr className="my-6 border-line" />

      <section>
        <h2 className="text-xl font-bold">About</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{sermon.overview}</p>
      </section>

      {sermon.key_points.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Key points</h2>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-[15px] leading-relaxed">
            {sermon.key_points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </section>
      )}

      {sermon.scriptures.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Scriptures</h2>
          <ul className="mt-3 space-y-2">
            {sermon.scriptures.map((s) => (
              <li key={s.label} className="rounded-xl border border-line-strong/60 px-4 py-3">
                <p className="text-sm font-semibold">
                  {s.label} <span className="font-normal text-muted uppercase">{s.translation}</span>
                </p>
                {s.text && <p className="mt-1 font-serif text-[16px] leading-relaxed">{s.text}</p>}
                {s.credit && <p className="mt-1 text-xs text-faint">{s.credit}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sermon.reflection_questions.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">For this week</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed">
            {sermon.reflection_questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-xs text-faint">Written with AI from the service and approved by your church.</p>
    </main>
  );
}
