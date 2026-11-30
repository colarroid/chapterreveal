import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth-flow";
import Link from "next/link";
import { AuthShell } from "@/components/auth";
import { canSignUpFrom, countryName, DEFAULT_COUNTRY, knownCountry } from "@/lib/geo";
import { whatsappLink } from "@/lib/brand";
import { pageMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/supabase/server";
import { onSite } from "@/lib/app-host";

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
  const seen = (await headers()).get("x-vercel-ip-country");
  // Churches sign up from Nigeria, the US and Canada for now (lib/geo.ts); an
  // invite to an existing church's team works from anywhere. Unknown (no
  // header, as running locally): the form, and the church step limits it.
  if (!invite && seen && !canSignUpFrom(seen)) return <NotYet country={countryName(knownCountry(seen))} />;
  const country = knownCountry(seen);
  return <AuthFlow mode="signup" invite={invite ?? ""} initialEmail={email ?? ""} country={canSignUpFrom(country) || invite ? country : DEFAULT_COUNTRY} />;
}

/** Sign up from somewhere churches can't yet: said plainly, with a way to reach us. */
function NotYet({ country }: { country: string }) {
  return (
    <AuthShell
      title="ReedArk isn't available in your country yet"
      subtitle={
        <>
          For now, churches in <span className="font-medium text-ink">Nigeria</span>, the <span className="font-medium text-ink">United States</span> and{" "}
          <span className="font-medium text-ink">Canada</span> can sign up. We&apos;re working on {country} and more.
        </>
      }
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <div className="space-y-3 text-sm text-muted">
        <p>Joining your church&apos;s media team? Use the invite link they sent you: it works from anywhere.</p>
        <p>
          Want ReedArk for your church?{" "}
          <a href={whatsappLink()} target="_blank" rel="noopener" className="font-medium text-accent hover:underline">
            Message us on WhatsApp
          </a>{" "}
          or{" "}
          <Link href={onSite("/contact")} className="font-medium text-accent hover:underline">
            get in touch
          </Link>
          , and we&apos;ll let you know when it opens there.
        </p>
      </div>
    </AuthShell>
  );
}
