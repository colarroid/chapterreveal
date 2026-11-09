import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth-flow";
import { safeReturn } from "@/lib/app-host";
import { pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

// Not a page anyone needs in search results; its links are still followed.
export const metadata = pageMetadata({ title: "Sign in", description: "Sign in to your church's ReedArk console.", path: "/login", index: false });

// The one sign-in page (on app.reedark.com; see lib/app-host.ts). `next` is
// where it came from: the church admin platform, or the members' app.
const HEADINGS = {
  church: { title: "Church admin", subtitle: "Sign in to review sermons and manage members. For church admins." },
  member: { title: "Sign in", subtitle: "Welcome back. Sign in to read your church's sermons." },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ link?: string; email?: string; next?: string; for?: string }> }) {
  const { link, email, next: rawNext, for: who } = await searchParams;
  const next = safeReturn(rawNext, (await headers()).get("host") ?? "") ?? "/scriptures";
  // Already signed in: straight on.
  if (await getSessionUser()) redirect(next);
  return (
    <AuthFlow
      mode="signin"
      initialEmail={email ?? ""}
      afterSignIn={next}
      heading={who === "church" || who === "member" ? HEADINGS[who] : undefined}
      notice={link === "expired" ? "That link has expired or was already used. Sign in, or request a new one." : undefined}
    />
  );
}
