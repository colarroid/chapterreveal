"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { AuthButton, AuthField, AuthShell } from "./auth";
import { CODE_LENGTH, CodeBoxes } from "./code-boxes";
import { Notice } from "./ui";

// Church members sign in with a code by email: no password to remember, on a
// phone, straight after scanning. With `church`, this is that church's sign-up
// and connects them to it; without, it signs an existing member back in.
// The email also carries a link, which lands them back here signed in.

export function MemberAuth({ church, signedIn = false }: { church?: { name: string; slug: string }; signedIn?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"details" | "code">("details");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const home = () => {
    router.replace("/my-church");
    router.refresh();
  };

  async function join() {
    if (!church) return home();
    const { error } = await supabaseBrowser().rpc("join_church", { p_slug: church.slug });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    home();
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const next = church ? `/c/${church.slug}` : "/my-church";
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: {
        // Only a church's link can make a new account here.
        shouldCreateUser: !!church,
        data: church ? { first_name: firstName.trim(), last_name: lastName.trim() } : undefined,
        emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) {
      setError(church ? error.message : "We couldn't find that email. To join, scan your church's QR code or open its link.");
      return;
    }
    setStep("code");
  }

  async function checkCode(token: string) {
    setBusy(true);
    setError("");
    const { error } = await supabaseBrowser().auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (error) {
      setError("That code isn't right, or it has expired. Check it, or go back and send a new one.");
      setCode("");
      setBusy(false);
      return;
    }
    await join();
  }

  const consent = church && (
    <label className="flex items-start gap-2.5 text-sm leading-snug text-muted">
      <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 shrink-0" />
      <span>
        I agree that ReedArk stores my name and email and that I joined {church.name}, which may show my faith, so I can read its sermons. {church.name} can see that I joined. I can leave at any time. See the{" "}
        <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2">
          Privacy Policy
        </a>
        .
      </span>
    </label>
  );

  if (signedIn && church) {
    return (
      <AuthShell title={`Join ${church.name}`} subtitle="Read its sermon summaries and the scriptures from each service.">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            void join();
          }}
        >
          {error && <Notice tone="error">{error}</Notice>}
          {consent}
          <AuthButton type="submit" disabled={busy || !agreed}>
            {busy ? "Joining…" : "Join"}
          </AuthButton>
        </form>
      </AuthShell>
    );
  }

  if (step === "code") {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a code to ${email.trim()}. Enter it here, or use the link in the email.`}>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void checkCode(code);
          }}
        >
          {error && <Notice tone="error">{error}</Notice>}
          <CodeBoxes value={code} onChange={setCode} onComplete={(c) => void checkCode(c)} disabled={busy} />
          <AuthButton type="submit" disabled={busy || code.length < CODE_LENGTH}>
            {busy ? "Checking…" : church ? "Join" : "Sign in"}
          </AuthButton>
          <button
            type="button"
            onClick={() => {
              setCode("");
              setError("");
              setStep("details");
            }}
            className="block w-full text-center text-sm text-muted underline underline-offset-4"
          >
            Send a new code
          </button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={church ? `Join ${church.name}` : "Sign in with a code"}
      subtitle={church ? "Read its sermon summaries and the scriptures from each service." : "For church members. We'll email you a code."}
    >
      <form className="space-y-5" onSubmit={(e) => void sendCode(e)}>
        {error && <Notice tone="error">{error}</Notice>}
        {church && (
          <div className="grid gap-5 sm:grid-cols-2">
            <AuthField label="First name" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <AuthField label="Last name" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        )}
        <AuthField label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {consent}
        <AuthButton type="submit" disabled={busy || (!!church && !agreed)}>
          {busy ? "Sending…" : "Email me a code"}
        </AuthButton>
      </form>
    </AuthShell>
  );
}
