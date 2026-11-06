import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

interface Sermon {
  church_name: string;
  title: string;
  preacher: string | null;
  overview: string;
  key_points: string[];
  reflection_questions: string[];
  scriptures: { label: string; translation: string; text?: string | null; credit?: string | null }[];
  preached_at: string;
}

// One approved sermon, for someone who joined its church. The database gives it
// to no one else (member_sermon, migration 0066).
export default async function MemberSermonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("member_sermon", { p_id: id });
  const sermon = (data as Sermon[] | null)?.[0];
  if (!sermon) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-12">
      <Link href="/my-church" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Sermons
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{sermon.title}</h1>
      <p className="mt-1 text-sm text-muted">
        {new Date(sermon.preached_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        {sermon.preacher && ` · ${sermon.preacher}`} · {sermon.church_name}
      </p>

      <p className="mt-6 text-[17px] leading-relaxed">{sermon.overview}</p>

      {sermon.key_points.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold">Key points</h2>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-[15px] leading-relaxed">
            {sermon.key_points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </section>
      )}

      {sermon.scriptures.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold">Scriptures</h2>
          <ul className="mt-3 space-y-2">
            {sermon.scriptures.map((s) => (
              <li key={s.label} className="card px-4 py-3">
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
          <h2 className="font-bold">For this week</h2>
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
