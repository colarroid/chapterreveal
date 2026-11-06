import { ScrollText } from "lucide-react";
import { Logo } from "@/components/ui";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { Greeting } from "./greeting";
import { Empty, SermonCards, type MemberSermon } from "./sermon-card";

// A member's home, laid out like a jobs app's: a tinted greeting across the
// top, then the sermons as bordered cards, newest first.
export default async function MyChurchPage() {
  const supabase = await supabaseServer();
  const user = await getSessionUser();
  const [{ data: sermons }, { data: churches }, { data: profile }] = await Promise.all([
    supabase.rpc("member_sermons"),
    supabase.rpc("member_churches"),
    supabase.from("profiles").select("first_name").eq("id", user?.id ?? "").maybeSingle(),
  ]);
  const rows = (sermons ?? []) as MemberSermon[];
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
          <Empty icon={ScrollText} title="You haven't joined a church yet" line="Scan your church's QR code, or open the link it shared, to join." />
        ) : !rows.length ? (
          <Empty icon={ScrollText} title="No sermons yet" line="Sermons appear here once your church has approved them." />
        ) : (
          <SermonCards sermons={rows} showChurch={joined.length > 1} />
        )}
      </main>
    </>
  );
}
