"use client";

import { useRouter } from "next/navigation";
import { confirmDialog } from "@/components/confirm";
import { supabaseBrowser } from "@/lib/supabase/client";

export function LeaveChurch({ churchId, name }: { churchId: string; name: string }) {
  const router = useRouter();

  async function leave() {
    const yes = await confirmDialog({ title: `Leave ${name}?`, body: "You stop seeing its sermons, and it no longer shows you as joined. You can join again from its link.", confirmLabel: "Leave", danger: true });
    if (!yes) return;
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from("church_followers").delete().eq("church_id", churchId).eq("user_id", data.user.id);
    router.refresh();
  }

  return (
    <button type="button" onClick={() => void leave()} className="underline underline-offset-4 hover:text-ink">
      Leave {name}
    </button>
  );
}
