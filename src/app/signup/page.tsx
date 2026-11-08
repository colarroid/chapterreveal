import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth-flow";
import { knownCountry } from "@/lib/geo";
import { pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = pageMetadata({
  title: "Create your account",
  description: "Set up ReedArk for your church in minutes. Free to start, no card needed: scripture and lyrics on your projector and livestream as they're preached and sung.",
  path: "/signup",
  // An account page: kept out of search results, its links still followed.
  index: false,
});

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string; email?: string }> }) {
  const { invite, email } = await searchParams;
  // Already signed in: to the console, or to join with the invite.
  if (await getSessionUser()) redirect(invite ? `/onboarding?invite=${encodeURIComponent(invite)}` : "/scriptures");
  // Where the visitor is, from the hosting: a church in Canada starts on Canada.
  const country = knownCountry((await headers()).get("x-vercel-ip-country"));
  return <AuthFlow mode="signup" invite={invite ?? ""} initialEmail={email ?? ""} country={country} />;
}
