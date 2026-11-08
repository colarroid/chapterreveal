"use client";

import { CaretRight, Monitor, SignOut, type Icon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { confirmDialog } from "@/components/confirm";
import { GenderPicker, type Gender } from "@/components/gender-picker";
import { Button, Field, Notice } from "@/components/ui";
import { MIN_PASSWORD, passwordStrength } from "@/lib/password-strength";
import { supabaseBrowser } from "@/lib/supabase/client";

type Note = { tone: "ok" | "error"; text: string } | null;

/** One titled group, in the same card as the sermons. */
function Group({ title, note, children }: { title: string; note?: Note; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="px-1 text-sm font-semibold text-muted">{title}</h2>
      <div className="mt-2 rounded-xl border border-line-strong/60 p-4">
        {note && (
          <div className="mb-4">
            <Notice tone={note.tone}>{note.text}</Notice>
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

function LinkRow({ href, icon: RowIcon, label }: { href: string; icon: Icon; label: string }) {
  return (
    <a href={href} className="flex h-12 items-center gap-3 px-4 text-[15px] font-medium transition-colors hover:bg-surface-2">
      <RowIcon size={20} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <CaretRight size={16} className="shrink-0 text-faint" />
    </a>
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
      location.replace("/");
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(null);
    setDeleteNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-7 px-4 pt-8 pb-10">
      <h1 className="text-2xl font-bold">Settings</h1>

      <div className="flex items-center gap-3 px-1">
        <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-black text-lg font-bold text-white">
          {initials}
        </span>
        <div className="min-w-0">
          {name && <p className="truncate text-[17px] font-bold">{name}</p>}
          <p className="truncate text-sm text-muted">{email}</p>
        </div>
      </div>

      <Group title="Profile" note={profileNote}>
        <form className="space-y-4" onSubmit={(e) => void saveProfile(e)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <Field label="Last name" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          {initialGender !== null && <GenderPicker value={gender ?? ""} onChange={setGender} />}
          <Button size="sm" variant="secondary" type="submit" loading={busy === "profile"} disabled={busy !== null || (!nameChanged && !genderChanged)}>
            Save changes
          </Button>
        </form>
      </Group>

      {churches.length > 0 && (
        <Group title="Your churches" note={churchNote}>
          <ul className="-my-1 divide-y divide-line">
            {churches.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate text-[15px] font-medium">{c.name}</span>
                <Button size="sm" variant="secondary" loading={leaving === c.id} disabled={leaving !== null} onClick={() => void leaveChurch(c)}>
                  Leave
                </Button>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {emailUpdates !== null && (
        <Group title="Emails" note={emailNote}>
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">New sermons</span>
              <span className="mt-0.5 block text-sm leading-snug text-muted">Email me when my church approves a new sermon.</span>
            </span>
            <input type="checkbox" checked={emailUpdates} onChange={(e) => void saveEmailUpdates(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#121212]" />
          </label>
        </Group>
      )}

      <Group title="Password" note={passwordNote}>
        <form className="space-y-4" onSubmit={(e) => void savePassword(e)}>
          <Field label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={password} onChange={(e) => setPassword(e.target.value)} hint={password && weak ? "Too weak: use more characters, or mix letters, numbers and symbols." : undefined} />
          <Button size="sm" variant="secondary" type="submit" loading={busy === "password"} disabled={busy !== null || !password || weak}>
            Change password
          </Button>
        </form>
      </Group>

      <section aria-label="Account">
        <h2 className="px-1 text-sm font-semibold text-muted">Account</h2>
        <div className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line-strong/60">
          {onTeam && <LinkRow href="/scriptures" icon={Monitor} label="Open the console" />}
          <LinkRow href="/auth/signout" icon={SignOut} label="Sign out" />
        </div>
      </section>

      {!onTeam && (
        <section aria-label="Delete account" className="border-t border-line pt-6">
          {deleteNote && (
            <div className="mb-4">
              <Notice tone={deleteNote.tone}>{deleteNote.text}</Notice>
            </div>
          )}
          <h2 className="font-bold">Delete account</h2>
          <p className="mt-1 text-sm text-muted">Removes your name, email, saved sermons and the churches you joined. This can&apos;t be undone.</p>
          <Button size="sm" variant="danger" className="mt-3" loading={busy === "delete"} disabled={busy !== null} onClick={() => void deleteAccount()}>
            Delete my account
          </Button>
        </section>
      )}
    </main>
  );
}
