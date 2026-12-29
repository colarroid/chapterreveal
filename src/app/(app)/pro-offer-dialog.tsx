"use client";

import { WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { Check, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Dropdown } from "@/components/dropdown";
import { SpikeOrb } from "@/components/spike-orb";
import { COUNTRIES, REGIONS, regionLabel } from "@/lib/geo";
import { FREE_SERVICE_HOURS } from "@/lib/plans";
import type { OfferFor } from "./pro-offer";

// The offer, its form and the thank-you, in one dialog (pro-offer.tsx opens
// it). The form is as bare as it can be: no boxes, a line under each field,
// the label resting on the line until there's something in it.

const COUNTRY_OPTIONS = COUNTRIES.map((c) => ({ value: c.code, label: c.name }));

const BUTTON =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-accent-fill px-5 text-sm font-semibold whitespace-nowrap text-on-accent outline-none transition hover:brightness-105 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-menu disabled:pointer-events-none disabled:opacity-70";
const TITLE = "text-[26px] leading-[1.1] font-semibold tracking-[-0.03em] text-balance break-words sm:text-[30px]";

/** The line a field stands on. */
const LINE = "border-b border-ink/20 transition-colors duration-150 focus-within:border-ink hover:border-ink/40 focus-within:hover:border-ink";
const LABEL_UP = "pointer-events-none absolute left-0 text-muted";

function LineField({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={`relative block ${LINE}`}>
      <input {...props} placeholder=" " className="peer block h-14 w-full bg-transparent pt-5 text-[15px] text-ink outline-none" />
      <span
        className={`${LABEL_UP} top-1.5 text-xs transition-[top,font-size] duration-150 ease-out peer-placeholder-shown:top-5 peer-placeholder-shown:text-[15px] peer-focus:top-1.5 peer-focus:text-xs motion-reduce:transition-none`}
      >
        {label}
      </span>
    </label>
  );
}

function LinePicker({ label, ...props }: { label: string } & Omit<ComponentProps<typeof Dropdown>, "ariaLabel" | "className">) {
  return (
    <div className={`relative ${LINE}`}>
      <span className={`${LABEL_UP} z-10 ${props.value ? "top-1.5 text-xs" : "top-5 text-[15px]"}`}>{label}</span>
      <Dropdown
        {...props}
        ariaLabel={label}
        placeholder=" "
        menuClassName="[&_ul]:max-h-40"
        className="h-14 [&_.dropdown-option]:text-sm! [&_.dropdown-option]:font-normal! [&_.dropdown-trigger]:text-[15px]! [&_.dropdown-trigger]:font-normal! [&>button]:rounded-none [&>button]:bg-transparent [&>button]:px-0 [&>button]:pt-5 [&>button]:hover:bg-transparent [&>button]:focus-visible:ring-0"
      />
    </div>
  );
}

function Perk({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[15px] leading-snug">
      <Check size={16} strokeWidth={2.4} className="mt-0.5 shrink-0 text-accent" />
      {children}
    </li>
  );
}

export default function ProOfferDialog({ offer, onClose }: { offer: OfferFor; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<"offer" | "details" | "done">("offer");
  const [me, setMe] = useState({ first: offer.firstName, last: offer.lastName, phone: offer.phone });
  const [church, setChurch] = useState(offer.churchName);
  const [address, setAddress] = useState(offer.address);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const regions = REGIONS[address.country];

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // The page behind doesn't scroll while it's open.
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, []);

  // The keyboard goes to the dialog at each step: the button pressed is gone,
  // and keys left with the page would reach what's behind.
  useEffect(() => dialog.current?.focus(), [step]);

  const close = () => {
    if (busy) return;
    // The names saved with the claim, in the sidebar and Settings.
    if (step === "done") router.refresh();
    onClose();
  };

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/pro-offer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: me.first, lastName: me.last, phone: me.phone, churchName: church, ...address }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { error?: string; phone?: string } | null;
    setBusy(false);
    if (!res?.ok) return setError(body?.error ?? "That couldn't be sent. Check the connection and try again.");
    if (body?.phone) setMe((m) => ({ ...m, phone: body.phone! }));
    setStep("done");
  }

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="offer-title"
      // Typed into while the consoles are locked (upgrade.tsx lets this through).
      data-upgrade-sheet
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      // Keys are the dialog's only, never the page behind it (Esc there blanks the projector).
      onKeyDown={(e) => e.stopPropagation()}
      className="dialog-in modal-surface m-auto max-h-[calc(100dvh-32px)] w-[min(840px,calc(100vw-32px))] max-w-none overflow-x-hidden overflow-y-auto p-0 outline-none"
    >
      <div className="relative flex flex-col md:min-h-[520px] md:flex-row">
        {/* What's being given, the orb coming up out of the dark. */}
        <div className={`relative isolate shrink-0 overflow-hidden bg-[#070808] md:h-auto md:w-[320px] ${step === "details" ? "h-24" : "h-48"}`}>
          <div className="absolute inset-0 -z-20 bg-[radial-gradient(120%_70%_at_50%_100%,rgba(30,215,96,0.42),rgba(30,215,96,0.1)_55%,transparent_75%)]" />
          <SpikeOrb play lively className="absolute left-1/2 -z-10 h-[330px] w-[330px] -translate-x-1/2 max-md:top-24 md:-bottom-28 md:h-[380px] md:w-[380px]" />
          <div className="p-6 text-[#f5f3f0] md:p-8">
            <p className="console-label text-[#1ed760]">ReedArk Pro</p>
            <p className={`mt-2.5 leading-[0.95] font-semibold tracking-[-0.045em] md:mt-3 md:text-[52px] ${step === "details" ? "text-[26px]" : "text-[38px]"}`}>
              3 months <br className="max-md:hidden" />
              free
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col p-6 sm:p-9">
          {step === "offer" && (
            <div className="my-auto">
              <p className="text-sm text-muted">Welcome back{me.first && `, ${me.first}`}</p>
              <h2 id="offer-title" className={`mt-2 ${TITLE}`}>
                A gift for {offer.churchName}
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                Three months of Pro, on us. The Free plan stops at {FREE_SERVICE_HOURS} hours of service time; Pro has no limit, so ReedArk can be there for every
                service.
              </p>
              <ul className="mt-6 space-y-3">
                <Perk>Unlimited service time, Sundays and midweek</Perk>
                <Perk>Verses, lyrics, slides and sermon points, all included</Perk>
                <Perk>No card needed. You go back to Free after 3 months</Perk>
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <button type="button" onClick={() => setStep("details")} className={BUTTON}>
                  Claim 3 months free
                </button>
                <button type="button" onClick={close} className="h-10 text-sm font-medium text-muted transition hover:text-ink">
                  Not now
                </button>
              </div>
              <p className="mt-5 text-xs text-faint">Normally {offer.price} a month</p>
            </div>
          )}

          {step === "details" && (
            <form className="plain-dropdown my-auto" onSubmit={claim}>
              <h2 id="offer-title" className="pr-10 text-lg font-semibold tracking-[-0.02em]">
                Check your details
              </h2>
              <div className="mt-3 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                <LineField label="First name" autoComplete="given-name" required maxLength={80} value={me.first} onChange={(e) => setMe({ ...me, first: e.target.value })} />
                <LineField label="Last name" autoComplete="family-name" required maxLength={80} value={me.last} onChange={(e) => setMe({ ...me, last: e.target.value })} />
                <LineField label="Church name" autoComplete="organization" required minLength={3} maxLength={120} value={church} onChange={(e) => setChurch(e.target.value)} />
                <LineField
                  label="WhatsApp number"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  pattern="\+?[\d \(\)\-]{7,20}"
                  title="Digits, with an optional + and country code"
                  value={me.phone}
                  onChange={(e) => setMe({ ...me, phone: e.target.value })}
                />
                <LinePicker
                  label="Country"
                  searchable
                  required
                  value={address.country}
                  // A new country means the old state no longer applies.
                  onChange={(country) => setAddress({ ...address, country, region: "" })}
                  options={COUNTRY_OPTIONS}
                />
                {regions ? (
                  <LinePicker
                    label={regionLabel(address.country)}
                    required
                    value={address.region}
                    onChange={(region) => setAddress({ ...address, region })}
                    options={regions.map((r) => ({ value: r, label: r }))}
                  />
                ) : (
                  <LineField label={regionLabel(address.country)} autoComplete="address-level1" required maxLength={80} value={address.region} onChange={(e) => setAddress({ ...address, region: e.target.value })} />
                )}
                <div className="sm:col-span-2">
                  <LineField label="Church address" autoComplete="street-address" required minLength={5} maxLength={200} value={address.street} onChange={(e) => setAddress({ ...address, street: e.target.value })} />
                </div>
              </div>
              {error && (
                <p role="alert" className="mt-5 text-sm text-warning">
                  {error}
                </p>
              )}
              <div className="mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                <p className="min-w-0 flex-1 basis-44 text-xs leading-relaxed text-muted">We&apos;ll message you on WhatsApp to turn it on.</p>
                <button type="submit" aria-busy={busy} disabled={busy} className={BUTTON}>
                  {busy && <LoaderCircle size={14} className="animate-spin" />}
                  Claim 3 months free
                </button>
              </div>
            </form>
          )}

          {step === "done" && (
            <div className="my-auto" role="status">
              <WhatsappLogo size={36} weight="fill" aria-hidden className="text-accent" />
              <h2 id="offer-title" className={`mt-5 ${TITLE}`}>
                We&apos;ve got it, {me.first}
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                We&apos;ll message you on WhatsApp at <span className="whitespace-nowrap text-ink">{me.phone}</span> to turn on Pro for {church}.
              </p>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">Until then, carry on as usual. Everything you&apos;ve made is safe.</p>
              <button type="button" onClick={close} className={`${BUTTON} mt-7`}>
                Back to ReedArk
              </button>
            </div>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="absolute top-4 right-4 grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-muted transition hover:bg-surface-3 hover:text-ink"
      >
        <X size={17} />
      </button>
    </dialog>
  );
}
