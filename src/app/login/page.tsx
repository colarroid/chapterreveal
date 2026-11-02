import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth-flow";
import { pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

// Not a page anyone needs in search results; its links are still followed.
export const metadata = pageMetadata({ title: "Sign in", description: "Sign in to your church's ReedArk console.", path: "/login", index: false });

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ link?: string; email?: string }> }) {
  // Already signed in: straight to the console.
  if (await getSessionUser()) redirect("/scriptures");
  const { link, email } = await searchParams;
  return (
    <AuthFlow
      mode="signin"
      initialEmail={email ?? ""}
      notice={link === "expired" ? "That link has expired or was already used. Sign in, or request a new one." : undefined}
    />
  );
}
