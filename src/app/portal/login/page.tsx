import { redirect } from "next/navigation";
import { AuthFlow } from "@/components/auth-flow";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function PortalLoginPage() {
  if (await getSessionUser()) redirect("/");
  return <AuthFlow mode="signin" afterSignIn="/" heading={{ title: "Church admin", subtitle: "Sign in to review sermons and look after your members. For church admins." }} />;
}
