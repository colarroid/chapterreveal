"use client";

import { BadgeCheck, Check, Copy, Link2, LoaderCircle, MonitorPlay, Palette, RefreshCw, ShieldCheck, Trash2, UserPlus, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthField } from "@/components/auth";
import { ChurchAddressFields, type ChurchAddress } from "@/components/church-address";
import { Button, Chip, Field, IconButton, Notice } from "@/components/ui";
import { confirmDialog } from "@/components/confirm";
import { Dropdown } from "@/components/dropdown";
import { DEFAULT_COUNTRY } from "@/lib/geo";
import { DEFAULT_TRANSLATION, type TranslationInfo } from "@/lib/scripture/translations";
import { CONSOLE_CHANNEL, publishToConsoles, type ConsoleMessage } from "@/lib/live/screen";
import { cleanTakeDown, TAKE_DOWN_MAX, TAKE_DOWN_MIN, TAKE_DOWN_MODES, type TakeDownMode } from "@/lib/live/take-down";
import { formatServiceTime, FREE_SERVICE_HOURS, FREE_SERVICE_SECONDS, planEnded } from "@/lib/plans";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSiteOrigin } from "@/lib/use-origin";
import { SettingsNav, type NavGroup } from "./settings-nav";
import { onSite } from "@/lib/app-host";

/** Someone asking to join this church (migration 0077). */
export interface JoinRequest {
  id: string;
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  created_at: string;
}

export interface Member {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: string;
  joined_at: string;
}

interface Props {
  churchId: string;
  churchName: string;
  userId: string;
  isAdmin: boolean;
  screenToken: string;
  members: Member[];
  profile: { firstName: string; lastName: string; phone: string };
  address: ChurchAddress;
  invites: { id: string; code: string; role: string; expires_at: string }[];
  /** People asking to join (migration 0077), for admins. */
  requests: JoinRequest[];
  settings: Record<string, unknown>;
  translations: TranslationInfo[];
  /** On Pro (as set on the admin site) and when that ends (null: no end), and the service time used (null: not known). */
  plan: { paid: boolean; until: string | null; usedSeconds: number | null };
}

function Section({ id, icon: Icon, title, description, children }: { id: string; icon: typeof Users; title: string; description?: string; children?: React.ReactNode }) {
  return (
    // scroll-mt: clear of the sections strip on a narrow screen.
    <section id={id} className="scroll-mt-16 card p-6 sm:p-7 lg:scroll-mt-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-ink">
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <h2 className="console-title leading-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm leading-snug text-muted">{description}</p>}
        </div>
      </div>
      {children && <div className="mt-6 space-y-5">{children}</div>}
    </section>
  );
}

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The church's plan: Pro and until when, Free and its service time, or a Pro plan that has ended. */
function PlanSection({ plan }: { plan: { paid: boolean; until: string | null; usedSeconds: number | null } }) {
  const ended = plan.paid && planEnded(plan.until);
  const active = plan.paid && !ended;
  const used = plan.usedSeconds;
  const share = used === null ? 0 : Math.min(1, used / FREE_SERVICE_SECONDS);
  return (
    <Section
      id="plan"
      icon={BadgeCheck}
      title={active ? "Pro plan" : "Free plan"}
      description={
        active
          ? plan.until
            ? `Every feature and unlimited service time, until ${longDate(plan.until)}.`
            : "Every feature and unlimited service time."
          : ended
            ? `Your Pro plan ended on ${longDate(plan.until!)}. Everything you made is kept, and every feature still works, with the Free plan's ${FREE_SERVICE_HOURS} hours of service time.`
            : `Every feature, with ${FREE_SERVICE_HOURS} hours of service time in all. Pro has unlimited service time.`
      }
    >
      {!active && used !== null && (
        // How much of Free's service time is used: the time ReedArk listened.
        <div>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold">Service time</span>
            <span className={share >= 1 ? "font-semibold text-warning" : "text-muted"}>
              {formatServiceTime(used)} of {FREE_SERVICE_HOURS} h used
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label="Service time used">
            <div className={`h-full rounded-full ${share >= 1 ? "bg-warning" : "bg-accent-fill"}`} style={{ width: `${share * 100}%` }} />
          </div>
          {share >= 1 && <p className="mt-2 text-sm text-muted">All {FREE_SERVICE_HOURS} hours are used. Upgrade to Pro to keep listening; typing verses and showing slides by hand still work.</p>}
        </div>
      )}
      {!active && (
        // A new tab, so a service in progress isn't left.
        <a href={onSite("/pricing")} target="_blank" rel="noopener" className="text-sm font-semibold text-accent hover:underline">
          See plans
        </a>
      )}
    </Section>
  );
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(value);
    setTimeout(() => setCopied(null), 1500);
  };
  return { copied, copy };
}

/** "Grace Assembly, Lekki" -> "grace-assembly-lekki", for a first suggestion. */
function slugFrom(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { copied, copy } = useCopy();
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
          className="inset-field h-11 min-w-0 flex-1 rounded-full bg-bg px-4 font-mono text-xs text-muted"
        />
        <Button variant="secondary" onClick={() => copy(value)}>
          {copied === value ? <Check size={15} /> : <Copy size={15} />}
          {copied === value ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

export function Settings(p: Props) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const { copied, copy } = useCopy();
  // The main site's, so the addresses copied into OBS and vMix never change.
  const origin = useSiteOrigin();
  const [name, setName] = useState(p.churchName);
  const [translation, setTranslation] = useState(String(p.settings.translation ?? DEFAULT_TRANSLATION));
  const [takeDown, setTakeDown] = useState(() => cleanTakeDown(p.settings));
  const [takeSeconds, setTakeSeconds] = useState(String(cleanTakeDown(p.settings).seconds));
  const [address, setAddress] = useState<ChurchAddress>(p.address.country ? p.address : { ...p.address, country: DEFAULT_COUNTRY });
  const [me, setMe] = useState(p.profile);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // Which action is running, so only its button shows a spinner.
  const [busy, setBusy] = useState<string | null>(null);

  const out = p.screenToken && origin ? `${origin}/screen/${p.screenToken}` : "";
  // The output address: a random code until an admin picks a name for it.
  const customAddress = !/^[0-9a-f]{36}$/.test(p.screenToken);
  const [screenAddress, setScreenAddress] = useState(customAddress ? p.screenToken : slugFrom(p.churchName));

  // "Saved" clears itself; an error stays until the next try.
  useEffect(() => {
    if (msg?.tone !== "ok") return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  const groups: NavGroup[] = [
    {
      label: "Projection",
      items: [{ id: "output", label: "Output page", icon: MonitorPlay }, ...(p.isAdmin ? [{ href: "/settings/display", label: "Display", icon: Palette }] : [])],
    },
    { label: "Account", items: [{ id: "details", label: "Your details", icon: UserRound }] },
    {
      label: "Church",
      items: [
        ...(p.isAdmin
          ? [
              { id: "church", label: "Church details", icon: ShieldCheck },
              { id: "plan", label: "Plan", icon: BadgeCheck },
            ]
          : []),
        { id: "team", label: "Media team", icon: Users },
      ],
    },
  ];

  // One section at a time. The address says which, so a reload stays on it and a link can open it.
  const sections = groups.flatMap((g) => g.items.flatMap((i) => (i.id ? [i.id] : [])));
  const [open, setOpen] = useState(sections[0]);
  useEffect(() => {
    const fromAddress = () => {
      const id = window.location.hash.slice(1);
      if (sections.includes(id)) setOpen(id);
    };
    fromAddress();
    window.addEventListener("hashchange", fromAddress);
    return () => window.removeEventListener("hashchange", fromAddress);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the sections don't change while the page is open
  }, []);

  function openSection(id: string) {
    setOpen(id);
    window.history.replaceState(null, "", `#${id}`);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string, key: string) {
    setBusy(key);
    setMsg(null);
    const { error } = await fn();
    setBusy(null);
    setMsg(error ? { tone: "error", text: error.message } : { tone: "ok", text: ok });
    if (!error) router.refresh();
  }

  return (
    <main className="mx-auto w-full max-w-[68rem] px-4 py-8">
      <h1 className="text-lg font-medium tracking-[-0.02em]">Settings</h1>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:mt-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        <SettingsNav groups={groups} active={open} onOpen={openSection} />
        <div className="min-w-0 space-y-6">
        {open === "details" && (
<Section id="details" icon={UserRound} title="Your details" description="Your church admin sees these in the media team list.">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () =>
                  supabase
                    .from("profiles")
                    .update({ first_name: me.firstName.trim(), last_name: me.lastName.trim(), phone: me.phone.trim() || null, updated_at: new Date().toISOString() })
                    .eq("id", p.userId),
                "Your details are saved.",
                "me",
              );
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <AuthField label="First name" autoComplete="given-name" required maxLength={80} value={me.firstName} onChange={(e) => setMe({ ...me, firstName: e.target.value })} />
              <AuthField label="Last name" autoComplete="family-name" required maxLength={80} value={me.lastName} onChange={(e) => setMe({ ...me, lastName: e.target.value })} />
            </div>
            <AuthField
              label="Phone number"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              required
              pattern="\+?[\d \(\)\-]{7,20}"
              title="Digits, with an optional + and country code"
              value={me.phone}
              onChange={(e) => setMe({ ...me, phone: e.target.value })}
            />
            <Button type="submit" disabled={busy !== null} loading={busy === "me"}>
              Save details
            </Button>
          </form>
        </Section>
        )}

        {p.isAdmin && open === "church" && (
          <Section id="church" icon={ShieldCheck} title="Church details" description="Your church's name and address, its Bible, and how verses come off the screen.">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const wait = cleanTakeDown({ take_down_seconds: takeSeconds }).seconds;
                void run(
                  async () => {
                    // The newest settings are read and merged, so a look
                    // changed from the console since this page opened isn't
                    // overwritten with the copy this page loaded.
                    const { data } = await supabase.from("churches").select("settings").eq("id", p.churchId).maybeSingle();
                    const latest = (data?.settings as Record<string, unknown> | null) ?? p.settings;
                    const res = await supabase
                      .from("churches")
                      .update({
                        name: name.trim(),
                        country_code: address.country,
                        region: address.region.trim(),
                        street_address: address.street.trim() || null,
                        settings: { ...latest, translation, take_down: takeDown.mode, take_down_seconds: wait },
                      })
                      .eq("id", p.churchId);
                    // Open consoles use it at once. The translation only if it
                    // changed: saving the church's name mustn't switch the Bible.
                    if (!res.error) {
                      void publishToConsoles(supabase, p.churchId, {
                        type: "settings",
                        take_down: takeDown.mode,
                        take_down_seconds: wait,
                        ...(latest.translation !== translation ? { translation } : {}),
                      });
                    }
                    return res;
                  },
                  "Saved.",
                  "church",
                );
              }}
            >
              <Field label="Church name" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={120} />
              <ChurchAddressFields value={address} onChange={setAddress} />
              <div>
                <span className="text-sm font-bold">Default translation</span>
                <Dropdown
                  ariaLabel="Default translation"
                  value={translation}
                  onChange={setTranslation}
                  options={p.translations.map((t) => ({ value: t.id, label: t.short, hint: t.name }))}
                  className="mt-1.5 h-11 w-full text-[15px]"
                />
                <span className="mt-1.5 block text-xs text-muted">
                  What the console opens with. Operators can switch during a service.
                </span>
              </div>
              <div>
                <span className="text-sm font-bold">Take verses off the screen</span>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <Dropdown
                    ariaLabel="Take verses off the screen"
                    value={takeDown.mode}
                    onChange={(v) => setTakeDown((t) => ({ ...t, mode: v as TakeDownMode }))}
                    options={TAKE_DOWN_MODES.map((m) => ({ value: m.value, label: m.label }))}
                    className="h-11 w-full min-w-0 text-[15px] sm:flex-1"
                  />
                  {takeDown.mode !== "manual" && (
                    <label className="flex h-11 shrink-0 cursor-text items-center gap-2 rounded-full bg-surface-2 px-4 transition field-glow hover:bg-surface-3 sm:w-40">
                      <span className="sr-only">Seconds to wait</span>
                      <input
                        type="number"
                        min={TAKE_DOWN_MIN}
                        max={TAKE_DOWN_MAX}
                        value={takeSeconds}
                        onChange={(e) => setTakeSeconds(e.target.value)}
                        className="w-full min-w-0 bg-transparent text-[15px] tabular-nums outline-none"
                      />
                      <span className="text-sm text-muted">seconds</span>
                    </label>
                  )}
                </div>
                <span className="mt-1.5 block text-xs text-muted">
                  {takeDown.mode === "moves_on"
                    ? "A verse stays up while it's being read, then comes off after this long. Only the words go; the background stays."
                    : takeDown.mode === "time"
                      ? "A verse comes off this long after it goes up. Only the words go; the background stays."
                      : "Verses stay up until the operator presses Esc or shows another."}{" "}
                  {takeDown.mode !== "manual" && "Operators can keep a verse up from the console."}
                </span>
              </div>
              <Button type="submit" disabled={busy !== null} loading={busy === "church"}>
                Save changes
              </Button>
            </form>
          </Section>
        )}

        {p.isAdmin && open === "plan" && <PlanSection plan={p.plan} />}
        {open === "team" && (
<Section id="team" icon={Users} title="Media team" description={p.isAdmin ? "Invite operators with a single-use code. Codes expire after 14 days." : undefined}>
          <ul className="space-y-1">
            {p.members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3 text-sm font-bold uppercase">{(m.first_name || m.email)[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {[m.first_name, m.last_name].filter(Boolean).join(" ") || m.email}
                    {m.user_id === p.userId && <span className="ml-1.5 font-normal text-faint">(you)</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {m.email}
                    {m.phone && <> · {m.phone}</>}
                  </span>
                </span>
                <Chip tone={m.role === "admin" ? "ok" : "neutral"}>{m.role === "admin" ? "Admin" : "Operator"}</Chip>
                {p.isAdmin && m.user_id !== p.userId && (
                  <IconButton
                    label={`Remove ${m.email}`}
                    className="hover:text-negative-ink"
                    onClick={async () => {
                      if (await confirmDialog({ title: `Remove ${m.email}?`, body: "They lose access to this church straight away.", confirmLabel: "Remove", danger: true })) {
                        void run(() => supabase.from("church_members").delete().eq("church_id", p.churchId).eq("user_id", m.user_id), "Removed.", `remove-${m.user_id}`);
                      }
                    }}
                  >
                    {busy === `remove-${m.user_id}` ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  </IconButton>
                )}
              </li>
            ))}
          </ul>

          {p.isAdmin && (
            <>
              {p.requests.length > 0 && (
                <div>
                  <p className="text-sm font-bold">Asking to join</p>
                  <ul className="mt-2 space-y-1">
                    {p.requests.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{[r.first_name, r.last_name].filter(Boolean).join(" ") || r.email}</span>
                          <span className="block truncate text-xs text-muted">
                            {r.email} · asked {new Date(r.created_at).toLocaleDateString()}
                          </span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Button
                            size="sm"
                            disabled={busy !== null}
                            loading={busy === `approve-${r.id}`}
                            onClick={() => void run(() => supabase.rpc("answer_join_request", { p_request: r.id, p_accept: true }), "Approved. They've joined as an operator.", `approve-${r.id}`)}
                          >
                            <Check size={14} /> Approve
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy !== null}
                            loading={busy === `decline-${r.id}`}
                            onClick={() => void run(() => supabase.rpc("answer_join_request", { p_request: r.id, p_accept: false }), "Declined.", `decline-${r.id}`)}
                          >
                            Decline
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.invites.length > 0 && (
                <div>
                  <p className="text-sm font-bold">Open invites</p>
                  <ul className="mt-2 space-y-1">
                    {p.invites.map((i) => {
                      const link = `${origin}/signup?invite=${i.code}`;
                      return (
                        <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3 py-2">
                          <span className="font-mono text-sm font-bold tracking-widest">{i.code}</span>
                          <Chip>{i.role === "admin" ? "Admin" : "Operator"}</Chip>
                          <span className="text-xs text-faint">expires {new Date(i.expires_at).toLocaleDateString()}</span>
                          <span className="ml-auto flex items-center gap-1">
                            <Button variant="ghost" size="sm" onClick={() => copy(link)}>
                              {copied === link ? <Check size={14} /> : <Link2 size={14} />}
                              {copied === link ? "Copied" : "Signup link"}
                            </Button>
                            <IconButton
                              label="Cancel invite"
                              className="hover:text-negative-ink"
                              onClick={() => void run(() => supabase.from("church_invites").delete().eq("id", i.id), "Invite cancelled.", `cancel-${i.id}`)}
                            >
                              {busy === `cancel-${i.id}` ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}
                            </IconButton>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy !== null} loading={busy === "invite-operator"}
                  onClick={() =>
                    void run(
                      () => supabase.from("church_invites").insert({ church_id: p.churchId, created_by: p.userId, role: "operator" }),
                      "Invite created. Share the code or the signup link.",
                      "invite-operator",
                    )
                  }
                >
                  <UserPlus size={16} /> Invite operator
                </Button>
                <Button
                  variant="outline"
                  disabled={busy !== null} loading={busy === "invite-admin"}
                  onClick={() =>
                    void run(() => supabase.from("church_invites").insert({ church_id: p.churchId, created_by: p.userId, role: "admin" }), "Admin invite created.", "invite-admin")
                  }
                >
                  Invite admin
                </Button>
              </div>
            </>
          )}
        </Section>
        )}
        {open === "output" && (
<Section id="output" icon={MonitorPlay} title="Output page" description="Links for your projector, and for vMix or OBS on the livestream.">
          {out ? (
            <>
              <div className="space-y-3">
                <h3 className="text-sm font-bold">Projector</h3>
                <CopyRow label="All projections: scripture, lyrics and slides (what Project opens)" value={out} />
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Scripture only</h3>
                <CopyRow label="Full screen" value={`${out}/scripture`} />
                <CopyRow label="Lower third, green background" value={`${out}/scripture/lower`} />
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Lyrics only</h3>
                <CopyRow label="Full screen" value={`${out}/lyrics`} />
                <CopyRow label="Lower third, green background" value={`${out}/lyrics/lower`} />
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Sermon points only</h3>
                <CopyRow label="Full screen" value={`${out}/points`} />
                <CopyRow label="Subtitle, green background" value={`${out}/points/lower`} />
                <p className="text-xs text-muted">
                  Shows the points whatever is on the main screen. To keep points off the main screen, turn off &quot;Show on main screen&quot; under Sermon points in the
                  Scriptures console.
                </p>
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Announcements only</h3>
                <CopyRow label="Along the bottom, green background" value={`${out}/announcements`} />
                <CopyRow label="Along the top, green background" value={`${out}/announcements?at=top`} />
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Frames</h3>
                <CopyRow label="Scripture and lyrics: green background, any size" value={`${out}/frame?bg=green`} />
                <CopyRow label="All projections: projector look, any size" value={`${out}/frame`} />
              </div>
              <p className="text-xs text-muted">
                Set browser inputs to 1920 × 1080, except the Frames: set those to the size of the area in your own lower-third design, then place them on
                it. The words fill the frame: on green to key out (change ?bg=green to ?bg=clear for a see-through background), or in the projector&apos;s
                look. Each scripture-only or lyrics-only output goes blank while the other kind is on screen. Anyone with these links
                can see what is on screen, but only signed-in members of your church can put anything on it.
              </p>
              {p.isAdmin && (
                <form
                  className="rounded-lg bg-surface-2 px-4 py-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      async () => {
                        const res = await supabase.rpc("set_screen_address", { p_address: screenAddress });
                        if (!res.error && typeof res.data === "string") {
                          // Consoles open in this browser switch to it at once.
                          if (typeof BroadcastChannel !== "undefined") {
                            const bc = new BroadcastChannel(CONSOLE_CHANNEL);
                            bc.postMessage({ type: "screen-token", token: res.data } satisfies ConsoleMessage);
                            bc.close();
                          }
                          router.refresh();
                        }
                        return res;
                      },
                      "Output address saved. Load the new link in vMix and on the projector once; it won't change again unless you change it.",
                      "address",
                    );
                  }}
                >
                  <p className="text-sm font-bold">Your own address</p>
                  <p className="mt-0.5 text-xs text-muted">A name that stays the same, easy to type into vMix: 6 to 40 letters, numbers and hyphens.</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-bg pl-4 font-mono text-xs text-muted inset-field">
                      <span className="shrink-0">{origin}/screen/</span>
                      <input
                        value={screenAddress}
                        onChange={(e) => setScreenAddress(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                        maxLength={40}
                        aria-label="Output address"
                        className="h-full min-w-0 flex-1 bg-transparent pr-4 text-ink outline-none"
                      />
                    </span>
                    <Button type="submit" variant="secondary" loading={busy === "address"} disabled={busy !== null || screenAddress.length < 6 || screenAddress === p.screenToken}>
                      Save address
                    </Button>
                  </div>
                </form>
              )}
              <details className="rounded-lg bg-surface-2 px-4 py-3 text-sm">
                <summary className="cursor-pointer font-semibold">Projector shortcut (always opens full screen)</summary>
                <div className="mt-3 space-y-3 text-muted">
                  <p>
                    The <span className="font-semibold text-ink">Project</span> button on the console is the fastest way to show verses, and keeps working if
                    the internet drops. If Chrome won&apos;t open it full screen on your PC, this desktop shortcut always will:
                  </p>
                  <CopyRow
                    label="Shortcut target (Windows)"
                    value={`"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk --window-position=1920,0 --user-data-dir="%LOCALAPPDATA%\\ScriptureProjector" "${out}"`}
                  />
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Right-click the desktop, choose New &gt; Shortcut, paste the target above, and name it Projector.</li>
                    <li>
                      <span className="font-mono text-xs">1920</span> is the width of the main monitor. If yours is different, change it so the window lands on
                      the projector.
                    </li>
                    <li>Double-click it before the service. Close it with Alt + F4.</li>
                  </ol>
                  <p className="text-xs">
                    The shortcut runs as its own copy of Chrome, so verses reach it through the internet (about a quarter of a second) rather than
                    instantly, and it pauses if the connection drops.
                  </p>
                </div>
              </details>
              {p.isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null} loading={busy === "rotate"}
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: "Make a new output link?",
                        body: "The old link goes blank straight away. Load the new link in vMix and on the projector, and reload the console on any other computer.",
                        confirmLabel: "Replace link",
                        danger: true,
                      })
                    ) {
                      void run(
                        async () => {
                          const res = await supabase.rpc("rotate_screen_token");
                          // Consoles open in this browser switch to the new link at once.
                          if (!res.error && typeof res.data === "string" && typeof BroadcastChannel !== "undefined") {
                            const bc = new BroadcastChannel(CONSOLE_CHANNEL);
                            bc.postMessage({ type: "screen-token", token: res.data } satisfies ConsoleMessage);
                            bc.close();
                          }
                          return res;
                        },
                        "New output link created. Copy it into vMix and the projector.",
                        "rotate",
                      );
                    }
                  }}
                >
                  <RefreshCw size={14} /> Replace link
                </Button>
              )}
            </>
          ) : (
            <p className="text-muted">Loading</p>
          )}
        </Section>
        )}

        </div>
      </div>

      {/* Where it's seen wherever on the page the button was. */}
      {msg && (
        <div className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md shadow-pop" role="status">
          <Notice tone={msg.tone}>{msg.text}</Notice>
        </div>
      )}
    </main>
  );
}
