"use client";

import { Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

// The contact form, in parloa.com's card: labels above plain fields on the
// light grey, 6 px corners, and the send button full width at the foot.

const FIELD =
  "mt-1.5 block w-full rounded-md bg-surface px-3 text-[15px] text-ink outline-none transition-shadow duration-150 placeholder:text-faint focus:ring-2 focus:ring-ink/70";

function Labelled({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="type-small text-muted">
        {label}
        {optional ? <span className="text-faint"> (optional)</span> : <span aria-hidden>*</span>}
      </span>
      {children}
    </label>
  );
}

/** `demo`: it asks for a time to be shown ReedArk, rather than a question. */
export function ContactForm({ demo = false }: { demo?: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  // When the form was first seen: one sent within seconds is a bot (the route checks).
  const startedAt = useRef(0);
  const start = () => {
    if (!startedAt.current) startedAt.current = Date.now();
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setState("sending");
    setError("");
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, demo, startedAt: startedAt.current }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!res?.ok) {
      setError(body?.error ?? "Your message couldn't be sent. Check the connection and try again.");
      setState("idle");
      return;
    }
    setState("sent");
  }

  if (state === "sent")
    return (
      <div className="py-6" role="status">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-accent-fill text-on-accent">
          <Check size={20} />
        </span>
        <p className="mt-5 font-serif text-[26px] leading-[1.15] font-[440] tracking-[-0.01em]">Thanks, we&apos;ve got it.</p>
        <p className="mt-3 type-body text-muted">{demo ? "We'll email to agree a time, usually within a working day." : "We'll reply by email, usually within a working day."}</p>
      </div>
    );

  return (
    <form onSubmit={submit} onFocus={start} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label="Name">
          <input name="name" required autoComplete="name" maxLength={120} className={`${FIELD} h-10`} />
        </Labelled>
        <Labelled label="Email">
          <input name="email" type="email" required autoComplete="email" maxLength={200} className={`${FIELD} h-10`} />
        </Labelled>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labelled label="Church" optional>
          <input name="church" autoComplete="organization" maxLength={160} className={`${FIELD} h-10`} />
        </Labelled>
        <Labelled label="Phone" optional>
          <input name="phone" type="tel" autoComplete="tel" maxLength={40} className={`${FIELD} h-10`} />
        </Labelled>
      </div>
      <Labelled label={demo ? "Days and times that suit you" : "How can we help?"}>
        <textarea name="message" required rows={5} placeholder={demo ? "For example: Tuesday or Thursday after 4pm, Lagos time" : undefined} maxLength={5000} className={`${FIELD} min-h-32 resize-y py-2.5 leading-normal`} />
      </Labelled>
      {/* For bots only: hidden from people and screen readers. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-px w-px opacity-0" />
      {error && (
        <p role="alert" className="rounded-md bg-warning/12 px-3 py-2.5 text-sm font-semibold text-warning">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={state === "sending"}
        className="type-button inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#1ed760] text-black transition-[filter,opacity] duration-[var(--speed-md)] hover:brightness-105 disabled:opacity-70"
      >
        {state === "sending" && <LoaderCircle size={15} className="animate-spin" />}
        {state === "sending" ? "Sending" : demo ? "Book a demo" : "Send message"}
      </button>
      <p className="type-caption text-muted">
        We use your details only to reply. See our{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
