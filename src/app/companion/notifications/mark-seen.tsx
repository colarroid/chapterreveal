"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Opening the notifications clears the dot on the navigation. */
export function MarkSeen() {
  const router = useRouter();
  useEffect(() => {
    void Promise.resolve(supabaseBrowser().rpc("mark_messages_seen")).then(() => router.refresh());
  }, [router]);
  return null;
}
