import { Notice } from "@/components/ui";
import { requirePortalAdmin, supabaseServer } from "@/lib/supabase/server";
import { PageHead } from "../ui";
import { MemberList, type Member } from "./list";

export const metadata = { title: "Members" };

export default async function MembersPage() {
  await requirePortalAdmin();
  const { data, error } = await (await supabaseServer()).rpc("church_congregation");
  return (
    <main className="portal-main">
      <PageHead title="Members" then="of your church." lead="Everyone who joined your church through its link or QR code." />
      {error ? (
        <div className="mt-10">
          <Notice tone="error">Couldn&apos;t load your members just now.</Notice>
        </div>
      ) : (
        <MemberList members={(data ?? []) as Member[]} />
      )}
    </main>
  );
}
