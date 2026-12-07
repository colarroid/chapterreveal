"use client";

import { At, Bell, CaretRight, Church, GenderIntersex, Lock, Monitor, SignOut, Trash, User, type Icon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { confirmDialog } from "@/components/confirm";
import { GENDER_LABEL, GenderPicker, type Gender } from "@/components/gender-picker";
import { Button, Field, Notice } from "@/components/ui";
import { MIN_PASSWORD, passwordStrength } from "@/lib/password-strength";
import { supabaseBrowser } from "@/lib/supabase/client";

type Note = { tone: "ok" | "error"; text: string } | null;

/**
 * One titled group, the way a phone's settings look: a small heading in
 * capitals, then its rows on one white card, divided where the text starts.
 */
function Group({ title, note, children }: { title: string; note?: Note; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="px-4 text-[13px] font-medium tracking-wide text-muted uppercase">{title}</h2>
      {note && (
        <div className="mt-2">
          <Notice tone={note.tone}>{note.text}</Notice>
        </div>
      )}
      <div className="mt-2 overflow-hidden rounded-2xl bg-bg shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_16px_rgba(0,0,0,0.04)]">{children}</div>
    </section>
  );
}

/** A row: an icon, its label, and a value or control on the right. The divider above starts where the text does. */
function Row({ icon: RowIcon, label, value, onClick, href, tone, children }: { icon: Icon; label: string; value?: ReactNode; onClick?: () => void; href?: string; tone?: "danger"; children?: ReactNode }) {
  const inner = (
    <>
      <RowIcon size={22} className={`shrink-0 ${tone === "danger" ? "text-negative-ink" : "text-ink/70"}`} />
      <span className="flex min-h-14 min-w-0 flex-1 items-center gap-3 border-t border-line py-3 pr-4 group-first/row:border-t-0">
        <span className={`min-w-0 flex-1 truncate text-[16px] ${tone === "danger" ? "font-medium text-negative-ink" : ""}`}>{label}</span>
        {value !== undefined && <span className="min-w-0 truncate text-[15px] text-muted">{value}</span>}
        {children}
        {(href || onClick) && <CaretRight size={16} className="shrink-0 text-faint" />}
      </span>
    </>
  );
  const cls = "group/row flex w-full items-center gap-4 pl-4 text-left transition-colors";
  if (href) return <a href={href} className={`${cls} hover:bg-surface`}>{inner}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={`${cls} hover:bg-surface`}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/** What a row opens into: a small form under it, on the same card. */
function Drawer({ children }: { children: ReactNode }) {
  return <div className="border-t border-line bg-surface/60 px-4 py-4">{children}</div>;
}

/** An on/off switch, like a phone's. */
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? "bg-[#121212]" : "bg-surface-3"}`}
    >
      <span className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

// A church member's account. Who they are at the top, then their profile, their
// password and their links, with deleting the account kept apart at the foot.
export function MemberSettings({
  userId,
  email,
  firstName: initialFirst,
  lastName: initialLast,
  onTeam,
  gender: initialGender,
  emailUpdates: initialEmailUpdates,
  churches,
}: {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  onTeam: boolean;
  /** Null when they haven't joined a church, so there's nothing to save it on. */
  gender: Gender | "" | null;
  /** Null when they haven't joined a church. */
  emailUpdates: boolean | null;
  /** The churches they've joined. */
  churches: { id: string; name: string }[];
}) {
  const router = useRouter();
  // What's saved, for knowing when there's something new to save.
  const [saved, setSaved] = useState({ firstName: initialFirst, lastName: initialLast, gender: initialGender });
  const [firstName, setFirstName] = useState(initialFirst);
  const [lastName, setLastName] = useState(initialLast);
  const [gender, setGender] = useState(initialGender);
  const [password, setPassword] = useState("");
  const [emailUpdates, setEmailUpdates] = useState(initialEmailUpdates);
  const [emailNote, setEmailNote] = useState<Note>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [churchNote, setChurchNote] = useState<Note>(null);
  const [busy, setBusy] = useState<"profile" | "password" | "delete" | null>(null);
  const [profileNote, setProfileNote] = useState<Note>(null);
  const [passwordNote, setPasswordNote] = useState<Note>(null);
  const [deleteNote, setDeleteNote] = useState<Note>(null);
  // The row opened to edit it, one at a time.
  const [open, setOpen] = useState<"name" | "gender" | "password" | null>(null);
  const toggle = (row: "name" | "gender" | "password") => setOpen((o) => (o === row ? null : row));
  const weak = passwordStrength(password, [firstName, lastName, email]) === "weak";

  const name = [saved.firstName, saved.lastName].map((n) => n.trim()).filter(Boolean).join(" ");
  const initials = `${saved.firstName.trim()[0] ?? ""}${saved.lastName.trim()[0] ?? ""}`.toUpperCase() || email[0]?.toUpperCase() || "?";
  const nameChanged = firstName.trim() !== saved.firstName.trim() || lastName.trim() !== saved.lastName.trim();
  const genderChanged = gender !== saved.gender;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy("profile");
    setProfileNote(null);
    const supabase = supabaseBrowser();
    const { error } = nameChanged
      ? await supabase.from("profiles").update({ first_name: firstName.trim(), last_name: lastName.trim(), updated_at: new Date().toISOString() }).eq("id", userId)
      : { error: null };
    const { error: genderError } = !error && genderChanged && gender ? await supabase.rpc("set_my_gender", { p_gender: gender }) : { error: null };
    setBusy(null);
    if (error || genderError) return setProfileNote({ tone: "error", text: "Couldn't save that just now. Try again." });
    setSaved({ firstName: firstName.trim(), lastName: lastName.trim(), gender });
    setProfileNote({ tone: "ok", text: "Saved." });
    router.refresh();
  }

  async function saveEmailUpdates(on: boolean) {
    const before = emailUpdates;
    setEmailUpdates(on);
    setEmailNote(null);
    const { error } = await supabaseBrowser().rpc("set_my_email_updates", { p_on: on });
    if (error) {
      setEmailUpdates(before);
      setEmailNote({ tone: "error", text: "Couldn't save that just now. Try again." });
    }
  }

  // Leaving a church: its sermons, messages and emails stop, and they're no
  // longer among its members. They can join again from its link or code.
  async function leaveChurch(church: { id: string; name: string }) {
    const yes = await confirmDialog({
      title: `Leave ${church.name}?`,
      body: "You'll stop seeing its sermons and messages, and it won't email you. You can join again by scanning its code.",
      confirmLabel: "Leave",
      danger: true,
    });
    if (!yes) return;
    setLeaving(church.id);
    setChurchNote(null);
    const { error } = await supabaseBrowser().from("church_followers").delete().eq("church_id", church.id).eq("user_id", userId);
    setLeaving(null);
    if (error) return setChurchNote({ tone: "error", text: "Couldn't leave just now. Try again." });
    setChurchNote({ tone: "ok", text: `You've left ${church.name}.` });
    router.refresh();
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setPasswordNote(null);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(null);
    setPasswordNote(error ? { tone: "error", text: error.message } : { tone: "ok", text: "Your password is changed." });
    if (!error) setPassword("");
  }

  async function deleteAccount() {
    const yes = await confirmDialog({
      title: "Delete your account?",
      body: "Your name, email, saved sermons and the churches you joined are removed for good. This can't be undone.",
      confirmLabel: "Delete my account",
      danger: true,
    });
    if (!yes) return;
    setBusy("delete");
    setDeleteNote(null);
    const res = await fetch("/api/account/delete", { method: "POST" }).catch(() => null);
    if (res?.ok) {
      await supabaseBrowser().auth.signOut({ scope: "local" }).catch(() => {});
      // Every copy of the sign-in, through the server (app/auth/signout).
      await fetch("/auth/signout", { redirect: "manual" }).catch(() => {});
      location.replace("/");
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(null);
    setDeleteNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
  }

  return (
    <main className="w-full flex-1 bg-surface">
      <div className="mx-auto w-full max-w-2xl space-y-8 px-4 pt-10 pb-12">
        <h1 className="px-1 text-[34px] leading-none font-bold tracking-tight">Settings</h1>

        <div className="flex items-center gap-3.5 px-1">
          <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#121212] text-lg font-bold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            {name && <p className="truncate text-[17px] font-bold">{name}</p>}
            <p className="truncate text-sm text-muted">{email}</p>
          </div>
        </div>

        <Group title="Info" note={profileNote}>
          <Row icon={User} label="Name" value={name || "Add your name"} onClick={() => toggle("name")} />
          {open === "name" && (
            <Drawer>
              <form className="space-y-4" onSubmit={(e) => void saveProfile(e)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="First name" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  <Field label="Last name" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <Button size="sm" type="submit" loading={busy === "profile"} disabled={busy !== null || !nameChanged}>
                  Save name
                </Button>
              </form>
            </Drawer>
          )}
          <Row icon={At} label="Email" value={email} />
          {initialGender !== null && (
            <>
              <Row icon={GenderIntersex} label="Gender" value={saved.gender ? GENDER_LABEL[saved.gender] : "Not set"} onClick={() => toggle("gender")} />
              {open === "gender" && (
                <Drawer>
                  <form className="space-y-4" onSubmit={(e) => void saveProfile(e)}>
                    <GenderPicker value={gender ?? ""} onChange={setGender} />
                    <Button size="sm" type="submit" loading={busy === "profile"} disabled={busy !== null || !genderChanged}>
                      Save
                    </Button>
                  </form>
                </Drawer>
              )}
            </>
          )}
        </Group>

        {churches.length > 0 && (
          <Group title={churches.length > 1 ? "Your churches" : "Your church"} note={churchNote}>
            {churches.map((c) => (
              <Row key={c.id} icon={Church} label={c.name}>
                <button
                  type="button"
                  disabled={leaving !== null}
                  onClick={() => void leaveChurch(c)}
                  className="shrink-0 rounded-full px-3 py-1.5 text-sm font-medium text-negative-ink transition hover:bg-negative/10 disabled:opacity-50"
                >
                  {leaving === c.id ? "Leaving…" : "Leave"}
                </button>
              </Row>
            ))}
          </Group>
        )}

        {emailUpdates !== null && (
          <Group title="Notifications" note={emailNote}>
            <Row icon={Bell} label="Email me new sermons">
              <Switch on={emailUpdates} label="Email me when my church approves a new sermon" onChange={(on) => void saveEmailUpdates(on)} />
            </Row>
          </Group>
        )}

        <Group title="Account" note={passwordNote}>
          <Row icon={Lock} label="Change password" onClick={() => toggle("password")} />
          {open === "password" && (
            <Drawer>
              <form className="space-y-4" onSubmit={(e) => void savePassword(e)}>
                <Field label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={password} onChange={(e) => setPassword(e.target.value)} hint={password && weak ? "Too weak: use more characters, or mix letters, numbers and symbols." : undefined} />
                <Button size="sm" type="submit" loading={busy === "password"} disabled={busy !== null || !password || weak}>
                  Change password
                </Button>
              </form>
            </Drawer>
          )}
          {onTeam && <Row icon={Monitor} label="Open the console" href="/scriptures" />}
          <Row icon={SignOut} label="Sign out" href="/auth/signout" />
        </Group>

        {!onTeam && (
          <section aria-label="Delete account" className="space-y-2">
            {deleteNote && <Notice tone={deleteNote.tone}>{deleteNote.text}</Notice>}
            <div className="overflow-hidden rounded-2xl bg-bg shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_16px_rgba(0,0,0,0.04)]">
              <Row icon={Trash} label={busy === "delete" ? "Deleting…" : "Delete my account"} tone="danger" onClick={busy === null ? () => void deleteAccount() : undefined} />
            </div>
            <p className="px-4 text-[13px] leading-snug text-muted">Removes your name, email, saved sermons and the churches you joined. This can&apos;t be undone.</p>
          </section>
        )}
      </div>
    </main>
  );
}
