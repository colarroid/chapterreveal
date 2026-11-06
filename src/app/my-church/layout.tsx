import { redirect } from "next/navigation";
import { ForceLight } from "@/components/theme";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = { title: { default: "Sermons", template: "%s · ReedArk" }, robots: { index: false, follow: false } };

// Where church members read their church's sermons, made for a phone.
export default async function MyChurchLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/login");
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <ForceLight />
      {children}
    </div>
  );
}
