"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog } from "@/components/confirm";
import { Button, Field, Notice } from "@/components/ui";
import { MIN_PASSWORD, passwordStrength } from "@/lib/password-strength";
import { supabaseBrowser } from "@/lib/supabase/client";

// A church member's account: their name and password, the churches they
// joined, and signing out.
export function MemberSettings({
  userId,
  email,
  firstName: initialFirst,
  lastName: initialLast,
  churches,
  onTeam,
}: {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  churches: { id: string; name: string }[];
  onTeam: boolean;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialFirst);
  const [lastName, setLastName] = useState(initialLast);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"name" | "password" | null>(null);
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

  async function leave(church: { id: string; name: string }) {
    const yes = await confirmDialog({ title: `Leave ${church.name}?`, body: "You stop seeing its sermons, and it no longer shows you as joined. You can join again from its link.", confirmLabel: "Leave", danger: true });
    if (!yes) return;
    const { error } = await supabaseBrowser().from("church_followers").delete().eq("church_id", church.id).eq("user_id", userId);
    if (error) setNote({ tone: "error", text: error.message });
    else router.refresh();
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

      <form className="space-y-4" onSubmit={(e) => void savePassword(e)}>
        <h2 className="font-bold">Change password</h2>
        <Field label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={password} onChange={(e) => setPassword(e.target.value)} hint={password && weak ? "Too weak: use more characters, or mix letters, numbers and symbols." : undefined} />
        <Button size="sm" variant="secondary" type="submit" loading={busy === "password"} disabled={busy !== null || weak}>
          Change password
        </Button>
      </form>

      {churches.length > 0 && (
        <section>
          <h2 className="font-bold">Your {churches.length === 1 ? "church" : "churches"}</h2>
          <ul className="mt-2 space-y-1">
            {churches.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-1 text-[15px]">
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <Button size="sm" variant="ghost" onClick={() => void leave(c)}>
                  Leave
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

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
    </main>
  );
}
