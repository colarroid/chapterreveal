"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthButton, AuthField, AuthShell } from "@/components/auth";
import { ChurchAddressFields, type ChurchAddress } from "@/components/church-address";
import { Notice } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

/** A church already on ReedArk that the one being set up might be (migration 0077). */
interface Match {
  id: string;
  name: string;
  region: string | null;
}

// Setting up a church, joining one with an invite code, or, when the church
// is already on ReedArk, asking its admins to let you in. Before a church is
// created, churches with a similar name are offered first ("SOGIZ" for Sons
// of God is Zion, "clcmarylandlagos@gmail.com" for CLC Maryland): the
// second member of a team setting their church up again is how churches
// ended up on ReedArk twice.

export function OnboardingForm({ invite, country, pending }: { invite: string; country: string; pending: { churchId: string; churchName: string } | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "join" | "matches" | "asked">(pending ? "asked" : invite ? "join" : "create");
  const [name, setName] = useState("");
  const [address, setAddress] = useState<ChurchAddress>({ country, region: "", street: "" });
  const [code, setCode] = useState(invite);
  const [matches, setMatches] = useState<Match[]>([]);
  const [askedFor, setAskedFor] = useState(pending?.churchName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(checked: boolean) {
    setBusy(true);
    setError("");
    const supabase = supabaseBrowser();
    if (!checked) {
      // Missing before migration 0077, or any error: go ahead and create.
      const { data } = await supabase.rpc("similar_churches", { p_name: name, p_country: address.country });
      if (Array.isArray(data) && data.length) {
        setMatches(data as Match[]);
        setMode("matches");
        setBusy(false);
        return;
      }
    }
    const { error } = await supabase.rpc("create_church", { p_name: name, p_country: address.country, p_region: address.region, p_street: address.street });
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    router.replace("/scriptures");
    router.refresh();
  }

  async function join() {
    setBusy(true);
    setError("");
    const { error } = await supabaseBrowser().rpc("accept_invite", { p_code: code });
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    router.replace("/scriptures");
    router.refresh();
  }

  async function ask(m: Match) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/join-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ churchId: m.id }) });
    setBusy(false);
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't go through. Try again.");
      return;
    }
    setAskedFor(m.name);
    setMode("asked");
  }

  async function withdraw() {
    setBusy(true);
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.from("join_requests").delete().eq("user_id", data.user.id);
    setBusy(false);
    setAskedFor("");
    setMode("create");
  }

  if (mode === "asked") {
    return (
      <AuthShell
        title="Request sent"
        subtitle={`We've asked ${askedFor || "your church"}'s admins to let you in. You'll be able to sign in to the console as soon as one of them approves.`}
        footer={
          <button type="button" onClick={() => void withdraw()} disabled={busy} className="font-medium text-accent hover:underline">
            Not your church? Set up a new one instead
          </button>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">Let them know you&apos;ve asked: they approve it in Settings, Media team.</p>
          <AuthButton type="button" disabled={busy} onClick={() => router.refresh()}>
            Check again
          </AuthButton>
        </div>
      </AuthShell>
    );
  }

  if (mode === "matches") {
    return (
      <AuthShell
        title="Is your church already on ReedArk?"
        subtitle="Someone from your church may have set it up already. Ask to join it, and its admins will let you in."
        footer={
          <button type="button" onClick={() => setMode("create")} className="font-medium text-accent hover:underline">
            Change the name
          </button>
        }
      >
        <div className="space-y-3">
          <ul className="space-y-2">
            {matches.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{m.name}</span>
                  {m.region && <span className="block truncate text-xs text-muted">{m.region}</span>}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void ask(m)}
                  className="shrink-0 rounded-full bg-accent-fill px-3.5 py-1.5 text-sm font-bold text-on-accent transition hover:brightness-105 disabled:opacity-50"
                >
                  Ask to join
                </button>
              </li>
            ))}
          </ul>
          {error && <Notice tone="error">{error}</Notice>}
          <AuthButton type="button" variant="secondary" disabled={busy} onClick={() => void create(true)}>
            {busy ? "Saving…" : `No, set up ${name.trim() || "my church"} as a new church`}
          </AuthButton>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={mode === "create" ? "Name your church" : "Join your church"}
      subtitle={mode === "create" ? "You'll be its admin. You can invite your media team afterwards." : "Enter the invite code your church admin gave you."}
      footer={
        <button type="button" onClick={() => setMode(mode === "create" ? "join" : "create")} className="font-medium text-accent hover:underline">
          {mode === "create" ? "I have an invite code" : "Set up a new church instead"}
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void (mode === "create" ? create(false) : join());
        }}
        className="space-y-4"
      >
        {mode === "create" ? (
          <>
            <AuthField
              label="Church name"
              required
              minLength={3}
              maxLength={120}
              autoFocus
              placeholder="e.g. RCCG Jesus House, Lekki"
              hint="Include your branch, parish or area, so your church can't be mistaken for another with the same name."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <ChurchAddressFields value={address} onChange={setAddress} signup />
          </>
        ) : (
          <AuthField label="Invite code" required placeholder="A1B2C3D4E5" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono tracking-widest" />
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <AuthButton type="submit" disabled={busy}>
          {busy ? "Saving…" : mode === "create" ? "Create church" : "Join church"}
        </AuthButton>
      </form>
    </AuthShell>
  );
}
