"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Button, Field, Notice } from "@/components/ui";
import { GenderSetting } from "../gender";
import { MIN_PASSWORD, passwordStrength } from "@/lib/password-strength";
import { supabaseBrowser } from "@/lib/supabase/client";

// A church member's account: their name and password, signing out, and
// deleting the account.
export function MemberSettings({
  userId,
  email,
  firstName: initialFirst,
  lastName: initialLast,
  onTeam,
  gender,
}: {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  onTeam: boolean;
  /** Null when they haven't joined a church. */
  gender: "male" | "female" | "" | null;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialFirst);
  const [lastName, setLastName] = useState(initialLast);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"name" | "password" | "delete" | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const weak = passwordStrength(password, [firstName, lastName, email]) === "weak";

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy("name");
    setNote(null);
    const { error } = await supabaseBrowser().from("profiles").update({ first_name: firstName.trim(), last_name: lastName.trim(), updated_at: new Date().toISOString() }).eq("id", userId);
    setBusy(null);
    setNote(error ? { tone: "error", text: error.message } : { tone: "ok", text: "Your name is saved." });
    if (!error) router.refresh();
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setNote(null);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(null);
    setNote(error ? { tone: "error", text: error.message } : { tone: "ok", text: "Your password is changed." });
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
    setNote(null);
    const res = await fetch("/api/account/delete", { method: "POST" }).catch(() => null);
    if (res?.ok) {
      await supabaseBrowser().auth.signOut({ scope: "local" }).catch(() => {});
      location.replace("/");
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(null);
    setNote({ tone: "error", text: data?.error ?? "Couldn't reach ReedArk just now." });
    window.scrollTo({ top: 0 });
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-8 px-4 pt-8 pb-10">
      <h1 className="text-2xl font-bold">Settings</h1>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}

      <form className="space-y-4" onSubmit={(e) => void saveName(e)}>
        <h2 className="font-bold">Your details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <Field label="Last name" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
        <p className="text-sm text-muted">Email: {email}</p>
        <Button size="sm" variant="secondary" type="submit" loading={busy === "name"} disabled={busy !== null}>
          Save details
        </Button>
      </form>

      {gender !== null && <GenderSetting initial={gender} />}

      <form className="space-y-4" onSubmit={(e) => void savePassword(e)}>
        <h2 className="font-bold">Change password</h2>
        <Field label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={password} onChange={(e) => setPassword(e.target.value)} hint={password && weak ? "Too weak: use more characters, or mix letters, numbers and symbols." : undefined} />
        <Button size="sm" variant="secondary" type="submit" loading={busy === "password"} disabled={busy !== null || weak}>
          Change password
        </Button>
      </form>

      <nav className="flex gap-4 border-t border-line pt-6 text-sm">
        {onTeam && (
          <a href="/scriptures" className="underline underline-offset-4">
            Open the console
          </a>
        )}
        <a href="/auth/signout" className="underline underline-offset-4">
          Sign out
        </a>
      </nav>

      {!onTeam && (
        <section>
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
