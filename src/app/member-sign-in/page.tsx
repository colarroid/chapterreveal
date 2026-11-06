import { redirect } from "next/navigation";
import { MemberAuth } from "@/components/member-auth";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = { title: "Sign in with a code", robots: { index: false, follow: false } };

export default async function MemberSignInPage() {
  if (await getSessionUser()) redirect("/my-church");
  return <MemberAuth />;
}
