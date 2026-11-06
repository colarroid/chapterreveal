import { Bell } from "@phosphor-icons/react/dist/ssr";
import { supabaseServer } from "@/lib/supabase/server";
import { MarkSeen } from "./mark-seen";

export const metadata = { title: "Notifications" };

interface Message {
  id: string;
  church_name: string;
  title: string;
  body: string;
  created_at: string;
}

// What a member's church has sent them, newest first.
export default async function MemberNotificationsPage() {
  const supabase = await supabaseServer();
  const [{ data }, { data: churches }] = await Promise.all([supabase.rpc("member_messages"), supabase.rpc("member_churches")]);
  const messages = (data ?? []) as Message[];
  const several = ((churches ?? []) as unknown[]).length > 1;
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-10">
      <MarkSeen />
      <h1 className="text-2xl font-bold">Notifications</h1>
      {!messages.length ? (
        <div className="mt-4 flex flex-col items-center rounded-xl border border-line-strong/60 px-6 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
            <Bell size={24} weight="fill" />
          </span>
          <p className="mt-4 font-bold">No notifications yet</p>
          <p className="mt-0.5 text-sm leading-snug text-muted">Messages from your church appear here.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {messages.map((m) => (
            <li key={m.id} className="rounded-xl border border-line-strong/60 p-4">
              <p className="text-sm text-muted">
                {new Date(m.created_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                {several && ` · ${m.church_name}`}
              </p>
              <p className="mt-1.5 text-[17px] leading-snug font-bold">{m.title}</p>
              <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-line">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
