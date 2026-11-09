import { supabaseServer } from "@/lib/supabase/server";
import { EmptyArt, SavedArt } from "../empty-art";
import { saveCounts, SermonCards, type MemberSermon } from "../sermon-card";

export const metadata = { title: "Saved" };

// Sermons this person saved, among those they can still read.
export default async function SavedSermonsPage() {
  const supabase = await supabaseServer();
  const [{ data: sermons }, { data: saved }, { data: churches }, saves] = await Promise.all([
    supabase.rpc("member_sermons"),
    supabase.from("saved_sermons").select("summary_id"),
    supabase.rpc("member_churches"),
    saveCounts(supabase),
  ]);
  const ids = new Set((saved ?? []).map((s) => s.summary_id as string));
  const rows = ((sermons ?? []) as MemberSermon[]).filter((s) => ids.has(s.id));

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-8 pb-10">
      <h1 className="text-2xl font-bold">Saved</h1>
      {rows.length ? (
        <SermonCards sermons={rows} showChurch={(churches ?? []).length > 1} saves={saves} />
      ) : (
        <EmptyArt art={<SavedArt />} title="Nothing saved yet" line="Open a sermon and press Save to keep it here." />
      )}
    </main>
  );
}
