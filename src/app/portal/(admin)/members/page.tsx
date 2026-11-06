import { Notice } from "@/components/ui";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { MemberList, type Member } from "./list";

export const metadata = { title: "Members" };

export default async function MembersPage() {
  await requirePortalAdmin();
  const { data, error } = await (await supabaseServer()).rpc("church_congregation");
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-bold">Members</h1>
      <p className="mt-1 text-sm text-muted">Everyone who joined your church through its link or QR code.</p>
      {error ? (
        <div className="mt-6">
          <Notice tone="error">Couldn&apos;t load your members just now.</Notice>
        </div>
      ) : (
        <MemberList members={(data ?? []) as Member[]} />
      )}
    </main>
  );
}
