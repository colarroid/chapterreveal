import { redirect } from "next/navigation";
import { ForceLight } from "@/components/theme";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";
import { GenderPrompt } from "./gender";

export const metadata = { title: { default: "Sermons", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// Where church members read their church's sermons, made for a phone.
export default async function MyChurchLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/login");
  const { data } = await (await supabaseServer()).rpc("member_status");
  const status = (data as { unread: number; needs_gender: boolean }[] | null)?.[0];
  return (
    // Room at the foot for the navigation, so it never covers the last card.
    <div className="flex min-h-dvh flex-col bg-bg pb-[calc(4.25rem+env(safe-area-inset-bottom))]">
      <ForceLight />
      {children}
      <BottomNav unread={Number(status?.unread ?? 0)} />
      {status?.needs_gender && <GenderPrompt />}
    </div>
  );
}
