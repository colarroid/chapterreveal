import { redirect } from "next/navigation";
import { ForceLight } from "@/components/theme";
import { Logo } from "@/components/ui";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: { default: "Sermons", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// Where church members read their church's sermons, made for a phone. Someone
// on a church's media team also has the console, and a way back to it.
export default async function MyChurchLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/member-sign-in");
  const supabase = await supabaseServer();
  const { data: team } = await supabase.from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f7f6]">
      <ForceLight />
      <header className="flex h-16 shrink-0 items-center gap-4 px-4">
        <Logo href="/my-church" variant="header" className="h-[20.4px]" />
        <nav className="ml-auto flex items-center gap-4 text-sm text-muted">
          {team && (
            <a href="/scriptures" className="hover:text-ink">
              Console
            </a>
          )}
          <a href="/auth/signout" className="hover:text-ink">
            Sign out
          </a>
        </nav>
      </header>
      {children}
    </div>
  );
}
