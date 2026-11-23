"use client";

import { LoaderCircle, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { canSignUpFrom, COUNTRIES, DEFAULT_COUNTRY, dialCode, withDialCode } from "@/lib/geo";
import { AuthButton, AuthField, AuthShell, GoogleMark, googleAuthEnabled } from "./auth";
import { Dropdown } from "./dropdown";

const COUNTRY_OPTIONS = COUNTRIES.map((c) => ({ value: c.code, label: c.name }));
/** Signing up a new church: only where churches can sign up from (lib/geo.ts). */
const SIGNUP_OPTIONS = COUNTRY_OPTIONS.filter((o) => canSignUpFrom(o.value));
import { CodeBoxes } from "./code-boxes";
import { Notice } from "./ui";

// Email first, then password, as on terms.so. The password field is in the
// page from the start (collapsed), so a password manager fills both at once;
// when it has, Continue signs in straight away and skips the second step.

type Mode = "signin" | "signup";

const COPY = {
  signin: {
    title: "Sign in",
    subtitle: "Welcome back. Sign in to open your church's console.",
    switchText: "Don't have an account?",
    switchLabel: "Sign up",
    switchHref: "/signup",
  },
  signup: {
    title: "Create your account",
    subtitle: "Set up your church in a few minutes.",
    switchText: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: "/login",
  },
};

export function AuthFlow({
  mode,
  invite = "",
  notice,
  initialEmail = "",
  afterSignIn = "/scriptures",
  heading,
  country: initialCountry = DEFAULT_COUNTRY,
}: {
  mode: Mode;
  invite?: string;
  notice?: string;
  initialEmail?: string;
  /** Where signing in leads: the console, unless it's the church admin platform. */
  afterSignIn?: string;
  heading?: { title: string; subtitle: string };
  /** Sign up starts on the visitor's own country, for the phone number and the church after. */
  country?: string;
}) {
  const router = useRouter();
  const copy = COPY[mode];
  // Sign in is one screen (email and password together). Sign up goes email
  // first, then the rest.
  const oneStep = mode === "signin";
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState(initialCountry);
  const dial = dialCode(country);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [exists, setExists] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mode === "signin" && initialEmail) passwordRef.current?.focus();
  }, [mode, initialEmail]);

  const next = mode === "signup" ? (invite ? `/onboarding?invite=${encodeURIComponent(invite)}` : "/onboarding") : afterSignIn;
  const callback = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function finish() {
    setBusy(true);
    setError("");
    setUnconfirmed(false);
    const supabase = supabaseBrowser();
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setBusy(false);
        if (error.code === "email_not_confirmed") setUnconfirmed(true);
        else setError(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
        return;
      }
      // Back to another of ReedArk's addresses (the church platform, the members' app) as a full page load.
      if (/^https?:/.test(afterSignIn)) return location.assign(afterSignIn);
      router.replace(afterSignIn);
      router.refresh();
      return;
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: callback(),
        // Copied into the profiles table by a database trigger.
        // The country starts the church's address on the next step.
        data: { first_name: firstName.trim(), last_name: lastName.trim(), phone: withDialCode(phone, country), country },
      },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    // A confirmed account already has this email. Supabase sends nothing and
    // returns a user with no identities rather than an error.
    if (data.user && data.user.identities?.length === 0) {
      setExists(true);
      return;
    }
    setSent(true);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Sign in: one request. A wrong email and a wrong password get the same
    // answer, so sign in never reveals which emails have accounts. Sign up
    // doesn't look the email up first either: an address that already has
    // an account is reported when the account is created (see finish).
    if (oneStep || step !== "email") {
      void finish();
      return;
    }
    setExists(false);
    setError("");
    // The name field is first on the next step and focuses itself.
    setStep("password");
  }

  async function google() {
    setError("");
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback() } });
    if (error) setError(error.message);
  }

  // Waiting for the email link: once it's clicked (often in another tab, or
  // on a phone), this tab notices the sign-in and carries on by itself.
  useSignedInElsewhere(sent, next);

  async function resend() {
    await supabaseBrowser().auth.resend({ type: "signup", email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding` } });
    setResent(true);
    // Signing in before confirming: on to the code they've just been sent.
    setUnconfirmed(false);
    setSent(true);
  }

  // The code in the email confirms the account in this browser, whichever
  // browser the email is read in.
  async function checkCode(token: string) {
    setChecking(true);
    setCodeError("");
    const { error } = await supabaseBrowser().auth.verifyOtp({ email, token, type: "signup" });
    if (error) {
      setCodeError("That code isn't right, or it has expired. Check it, or send a new one.");
      setCode("");
      setChecking(false);
      return;
    }
    // Signed in now: useSignedInElsewhere moves on.
  }

  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={
          <>
            Enter the 6-digit code we sent to <span className="font-medium text-ink">{email}</span> to verify your account. An account that isn&apos;t verified within 24 hours is removed, and you can sign up again.
          </>
        }
        footer={
          <button type="button" onClick={() => setSent(false)} className="font-medium text-accent hover:underline">
            Use a different email
          </button>
        }
      >
        <div className="space-y-5">
          {codeError && <Notice tone="error">{codeError}</Notice>}
          <CodeBoxes value={code} onChange={setCode} onComplete={(c) => void checkCode(c)} disabled={checking} />
          <ResendLink email={email} redirectTo={callback()} />
        </div>
      </AuthShell>
    );
  }

  const onPassword = step === "password";
  const showPassword = oneStep || onPassword;

  return (
    <AuthShell
      title={heading?.title ?? (invite && mode === "signup" ? "Join your church's media team" : copy.title)}
      subtitle={heading?.subtitle ?? (invite && mode === "signup" ? "Create an account, then we'll add you with your invite code." : copy.subtitle)}
      head={mode === "signin" ? <link rel="prefetch" href="/bibles/kjv.json" as="fetch" crossOrigin="anonymous" /> : undefined}
      footer={
        <>
          {copy.switchText}{" "}
          <Link href={invite ? `${copy.switchHref}?invite=${encodeURIComponent(invite)}` : copy.switchHref} className="font-medium text-accent hover:underline">
            {copy.switchLabel}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-6" noValidate={false}>
        {notice && <Notice>{notice}</Notice>}

        {onPassword && !oneStep ? (
          <div className="flex h-[52px] items-center justify-between border-[0.8px] border-line-strong bg-bg pr-2 pl-4 text-[15px]">
            <span className="truncate">{email}</span>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError("");
                setExists(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-sm font-medium text-muted hover:bg-surface hover:text-ink"
            >
              <Pencil size={13} /> Edit
            </button>
          </div>
        ) : (
          <AuthField
            label="Email address"
            type="email"
            name="email"
            autoComplete={mode === "signin" ? "username" : "email"}
            placeholder="Enter your email address"
            required
            autoFocus={!(oneStep && initialEmail)}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setExists(false);
            }}
          />
        )}

        {mode === "signup" && onPassword && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <AuthField
                label="First name"
                name="given-name"
                autoComplete="given-name"
                required
                maxLength={80}
                autoFocus
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <AuthField
                label="Last name"
                name="family-name"
                autoComplete="family-name"
                required
                maxLength={80}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            {/* Outlined like the fields around it (globals.css, .gender-picker), its label resting on the outline as theirs do once filled. */}
            <div className="gender-picker relative">
              <span className="pointer-events-none absolute -top-[9px] left-[18px] z-10 bg-bg px-1 text-[13px] leading-[18px] font-medium">Country</span>
              <Dropdown
                ariaLabel="Country"
                searchable
                required
                name="country"
                value={country}
                onChange={setCountry}
                options={invite ? COUNTRY_OPTIONS : SIGNUP_OPTIONS}
                className="h-12 w-full text-[15px]"
              />
            </div>
            <AuthField
              label="Phone number"
              type="tel"
              name="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder={dial ? `${dial} …` : "+ country code and number"}
              hint={dial ? `${dial} is added for you if you leave it out.` : undefined}
              required
              pattern="\+?[\d \(\)\-]{7,20}"
              title="Digits, with an optional + and country code"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </>
        )}

        {/* Always in the page so password managers can fill it; on sign up it
            appears on step two. */}
        <div className={showPassword ? "" : "pointer-events-none -mt-6 h-0 overflow-hidden opacity-0"} aria-hidden={!showPassword}>
          <AuthField
            ref={passwordRef}
            label="Password"
            type="password"
            name="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder={mode === "signin" ? "Enter your password" : "At least 8 characters"}
            required={showPassword}
            minLength={mode === "signup" ? 8 : undefined}
            tabIndex={showPassword ? 0 : -1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            action={
              oneStep ? (
                <Link href="/forgot-password" className="text-sm text-muted hover:text-ink">
                  Forgot password?
                </Link>
              ) : undefined
            }
          />
        </div>

        {exists && (
          <Notice tone="error">
            An account with this email already exists.{" "}
            <Link
              href={`/login?email=${encodeURIComponent(email)}${invite ? `&invite=${encodeURIComponent(invite)}` : ""}`}
              className="font-medium text-accent hover:underline"
            >
              Sign in instead
            </Link>
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {unconfirmed && (
          <Notice>
            Confirm your email first.{" "}
            {resent ? (
              "We sent a new code."
            ) : (
              <button type="button" onClick={resend} className="font-medium text-accent hover:underline">
                Send a code
              </button>
            )}
          </Notice>
        )}

        <AuthButton type="submit" disabled={busy} aria-busy={busy}>
          {busy ? (
            <LoaderCircle size={20} className="animate-spin" aria-label={mode === "signin" ? "Signing in" : "Creating account"} />
          ) : oneStep ? (
            "Sign in"
          ) : onPassword ? (
            "Create account"
          ) : (
            "Continue"
          )}
        </AuthButton>

        {googleAuthEnabled && (
          <>
            {/* "OR" between the two ways in, as on parloa.com. */}
            <div className="flex items-center gap-4 text-xs font-medium text-ink">
              <span className="h-px flex-1 bg-line" />
              OR
              <span className="h-px flex-1 bg-line" />
            </div>
            <AuthButton type="button" variant="secondary" onClick={google}>
              <GoogleMark /> Continue with Google
            </AuthButton>
          </>
        )}

        {mode === "signup" && (
          // New tabs, so nothing typed here is lost.
          <p className="text-center text-xs leading-relaxed text-muted">
            By creating an account you agree to the{" "}
            <Link href="/terms" target="_blank" className="font-medium text-ink underline underline-offset-2 hover:text-accent">
              Terms of Use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-ink underline underline-offset-2 hover:text-accent">
              Privacy Policy
            </Link>
            .
          </p>
        )}
      </form>
    </AuthShell>
  );
}

// Supabase refuses a second email to the same address within 60 seconds, so
// the button counts down instead of failing.
const RESEND_WAIT_S = 60;

/**
 * While `active`, watches for this browser becoming signed in (the email link
 * opened in another tab sets the shared cookie) and then goes to `next`.
 * Checks when the tab is looked at again, and every few seconds meanwhile.
 */
function useSignedInElsewhere(active: boolean, next: string) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const supabase = supabaseBrowser();
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      if (/^https?:/.test(next)) return location.assign(next);
      router.replace(next);
      router.refresh();
    };
    const check = async () => {
      if (done) return;
      const { data } = await supabase.auth.getSession();
      if (data.session) go();
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) go();
    });
    const onShow = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    const timer = setInterval(() => void check(), 3000);
    return () => {
      done = true;
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
      clearInterval(timer);
    };
  }, [active, next, router]);
}

function ResendLink({ email, redirectTo }: { email: string; redirectTo: string }) {
  const [wait, setWait] = useState(RESEND_WAIT_S);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function resend() {
    setState("sending");
    const { error } = await supabaseBrowser().auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } });
    if (error) {
      setState("error");
      setMessage(error.message);
      // "you can only request this after 42 seconds": wait that long.
      const seconds = Number(error.message.match(/(\d+) seconds?/)?.[1]);
      setWait(Number.isFinite(seconds) && seconds > 0 ? seconds : RESEND_WAIT_S);
      return;
    }
    setState("sent");
    setWait(RESEND_WAIT_S);
  }

  return (
    <div className="space-y-4">
      {state === "sent" && <Notice tone="ok">Sent again. Check your inbox and spam folder.</Notice>}
      {state === "error" && <Notice tone="error">{message}</Notice>}
      <AuthButton type="button" variant="secondary" onClick={resend} disabled={wait > 0 || state === "sending"}>
        {state === "sending" ? "Sending…" : wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
      </AuthButton>
    </div>
  );
}
