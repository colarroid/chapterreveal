"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MIN_PASSWORD, passwordStrength, type Strength } from "@/lib/password-strength";
import { supabaseBrowser } from "@/lib/supabase/client";
import { AuthButton, AuthField, AuthShell } from "./auth";
import { CODE_LENGTH, CodeBoxes } from "./code-boxes";
import { GenderPicker, type Gender } from "./gender-picker";
import { Notice } from "./ui";

// A church's sign-up: an account with a password, connected to that church.
// One email to confirm the address, by code, and none after that:
// members sign in with their password on the main sign-in page.

/** Seconds before another code can be asked for: Supabase refuses sooner than this. */
const RESEND_AFTER = 60;

const METER: Record<Strength, { bars: number; label: string; colour: string }> = {
  weak: { bars: 1, label: "Weak: use more characters, or mix letters, numbers and symbols", colour: "bg-negative" },
  fair: { bars: 2, label: "Good enough", colour: "bg-warning" },
  strong: { bars: 3, label: "Strong", colour: "bg-accent-fill" },
};

function PasswordMeter({ strength }: { strength: Strength }) {
  const { bars, label, colour } = METER[strength];
  return (
    <div className="px-1" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1 flex-1 rounded-full ${n <= bars ? colour : "bg-surface-3"}`} />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted">{label}</p>
    </div>
  );
}

export function MemberAuth({ church, signedIn = false }: { church: { name: string; slug: string }; signedIn?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"create" | "signin" | "code">("create");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const counting = resendIn > 0;
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [counting]);

  const strength = passwordStrength(password, [firstName, lastName, email]);

  async function join() {
    const { error } = await supabaseBrowser().rpc("join_church", gender ? { p_slug: church.slug, p_gender: gender } : { p_slug: church.slug });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.replace("/companion");
    router.refresh();
  }

  const callback = () => `${location.origin}/auth/callback?next=${encodeURIComponent(`/c/${church.slug}`)}`;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNote("");
    const { data, error } = await supabaseBrowser().auth.signUp({
      email: email.trim(),
      password,
      // member_church: where they were joining, for when they confirm from
      // another browser and only sign in later (see the onboarding page).
      options: { emailRedirectTo: callback(), data: { first_name: firstName.trim(), last_name: lastName.trim(), member_church: church.slug, gender } },
    });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    // A confirmed account already has this email: Supabase sends nothing and
    // returns a user with no identities rather than an error.
    if (data.user && data.user.identities?.length === 0) {
      setNote("You already have a ReedArk account with this email. Sign in to join.");
      setPassword("");
      setStep("signin");
      setBusy(false);
      return;
    }
    if (data.session) return void (await join());
    setBusy(false);
    setResendIn(RESEND_AFTER);
    setStep("code");
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError("That email and password don't match.");
      setBusy(false);
      return;
    }
    await join();
  }

  async function checkCode(token: string) {
    setBusy(true);
    setError("");
    const { error } = await supabaseBrowser().auth.verifyOtp({ email: email.trim(), token, type: "signup" });
    if (error) {
      setError("That code isn't right, or it has expired. Check it, or send a new one.");
      setCode("");
      setBusy(false);
      return;
    }
    await join();
  }

  async function resend() {
    setError("");
    setNote("");
    setCode("");
    setResendIn(RESEND_AFTER);
    const { error } = await supabaseBrowser().auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: callback() } });
    if (error) setError(error.message);
    else setNote("We sent a new code.");
  }

  const consent = (lead: string) => (
    <label className="flex items-start gap-2.5 text-sm leading-snug text-muted">
      <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 shrink-0" />
      <span>
        {lead} I agree to the{" "}
        <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-2">
          Terms of Use
        </a>{" "}
        and{" "}
        <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2">
          Privacy Policy
        </a>
        .
      </span>
    </label>
  );
  const subtitle = "Read its sermon summaries and the scriptures from each service.";

  if (signedIn) {
    return (
      <AuthShell title={`Join ${church.name}`} subtitle={subtitle}>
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
          {consent("By joining")}
          <AuthButton type="submit" disabled={busy || !agreed}>
            {busy ? "Joining…" : "Join"}
          </AuthButton>
        </form>
      </AuthShell>
    );
  }

  if (step === "code") {
    return (
      <AuthShell title="Confirm your email" subtitle={`Enter the 6-digit code we sent to ${email.trim()}. You only need to do this once.`}>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void checkCode(code);
          }}
        >
          {error && <Notice tone="error">{error}</Notice>}
          {note && <Notice tone="ok">{note}</Notice>}
          <CodeBoxes value={code} onChange={setCode} onComplete={(c) => void checkCode(c)} disabled={busy} />
          <AuthButton type="submit" disabled={busy || code.length < CODE_LENGTH}>
            {busy ? "Checking…" : "Join"}
          </AuthButton>
          <button
            type="button"
            disabled={counting}
            onClick={() => void resend()}
            className={`block w-full text-center text-sm text-muted tabular-nums ${counting ? "cursor-default" : "underline underline-offset-4"}`}
          >
            {counting ? `Send a new code in 0:${String(resendIn).padStart(2, "0")}` : "Send a new code"}
          </button>
        </form>
      </AuthShell>
    );
  }

  if (step === "signin") {
    return (
      <AuthShell
        title={`Join ${church.name}`}
        subtitle="Sign in to your account to join."
        footer={
          <button type="button" onClick={() => setStep("create")} className="underline underline-offset-4">
            Create an account instead
          </button>
        }
      >
        <form className="space-y-5" onSubmit={(e) => void signIn(e)}>
          {error && <Notice tone="error">{error}</Notice>}
          {note && <Notice>{note}</Notice>}
          <AuthField label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <AuthField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {consent("By joining")}
          <AuthButton type="submit" disabled={busy || !agreed}>
            {busy ? "Signing in…" : "Sign in and join"}
          </AuthButton>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={`Join ${church.name}`}
      subtitle={subtitle}
      footer={
        <>
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => {
              setError("");
              setNote("");
              setStep("signin");
            }}
            className="underline underline-offset-4"
          >
            Sign in
          </button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={(e) => void create(e)}>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid gap-5 sm:grid-cols-2">
          <AuthField label="First name" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <AuthField label="Last name" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
        <GenderPicker value={gender} onChange={setGender} />
        <AuthField label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthField label="Password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />
        {password && <PasswordMeter strength={strength} />}
        {consent("By creating an account")}
        <AuthButton type="submit" disabled={busy || !agreed || !gender || strength === "weak"}>
          {busy ? "Creating your account…" : "Create account"}
        </AuthButton>
      </form>
    </AuthShell>
  );
}
