import { after } from "next/server";
import { requireMembership, supabaseServer } from "@/lib/supabase/server";
import { baseFor, loadScripture, loadSlides, loadSongs } from "./data";
import { ConsoleLock } from "../upgrade";
import { Workspace } from "./workspace";

// The three consoles share this layout, which stays put while you move
// between them: their data loads once, side by side, and each console shows
// as soon as its own part arrives. The pages themselves render nothing.
export default async function ConsolesLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership();
  // Services left open by a closed laptop (three of four churches on their
  // first Sunday) are closed at their last activity, as History does,
  // without holding up the page. One quiet for less than half an hour is
  // left alone, and an ended one still resumes within the hour.
  const supabase = await supabaseServer();
  after(async () => {
    await supabase.rpc("close_stale_services", { p_church: m.churchId });
  });
  return (
    <>
      {/* Free's service time used: drawn, but every click and key asks to upgrade. */}
      <ConsoleLock>
        <Workspace base={baseFor(m)} scripture={loadScripture(m)} songs={loadSongs(m)} slides={loadSlides(m)} />
      </ConsoleLock>
      {children}
    </>
  );
}
