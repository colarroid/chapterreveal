import { notFound, redirect } from "next/navigation";
import { MemberAuth } from "@/components/member-auth";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Join your church", robots: { index: false, follow: false } };

// A church's one sign-up link, and what its QR code opens. Joining connects
// someone to this church; already joined, they go straight to its sermons.
export default async function JoinChurchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("church_by_slug", { p_slug: slug });
  const church = (data as { id: string; name: string }[] | null)?.[0];
  if (!church) notFound();

  const user = await getSessionUser();
  if (user) {
    const { data: joined } = await supabase.from("church_followers").select("church_id").eq("church_id", church.id).eq("user_id", user.id).maybeSingle();
    if (joined) redirect("/my-church");
  }
  return <MemberAuth church={{ name: church.name, slug: slug.toLowerCase() }} signedIn={!!user} />;
}
