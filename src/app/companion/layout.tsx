import { redirect } from "next/navigation";
import { ForceLight } from "@/components/theme";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";
import { GenderPrompt } from "./gender";
import { ScrollArea } from "./scroll-area";

export const metadata = { title: { default: "Sermons", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// Where church members read their church's sermons, made for a phone.
export default async function MyChurchLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/login?next=/companion&for=member");
  const { data } = await (await supabaseServer()).rpc("member_status");
  const status = (data as { unread: number; needs_gender: boolean }[] | null)?.[0];
  return (
    // The whole screen, held still: the pages scroll inside it (see scroll-area.tsx).
    <div className="fixed inset-0 flex flex-col bg-bg">
      <ForceLight />
      <ScrollArea>{children}</ScrollArea>
      <BottomNav unread={Number(status?.unread ?? 0)} />
      {status?.needs_gender && <GenderPrompt />}
    </div>
  );
}
