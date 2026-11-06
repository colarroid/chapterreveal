import { redirect } from "next/navigation";
import { ForceLight } from "@/components/theme";
import { getSessionUser } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";

export const metadata = { title: { default: "Sermons", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// Where church members read their church's sermons, made for a phone.
export default async function MyChurchLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/login");
  return (
    // Room at the foot for the navigation, so it never covers the last card.
    <div className="flex min-h-dvh flex-col bg-bg pb-[calc(4.25rem+env(safe-area-inset-bottom))]">
      <ForceLight />
      {children}
      <BottomNav />
    </div>
  );
}
