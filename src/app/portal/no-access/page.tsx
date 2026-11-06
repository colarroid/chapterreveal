import { ShieldAlert } from "lucide-react";
import { ForceLight } from "@/components/theme";
import { Logo } from "@/components/ui";

export const metadata = { title: "For church admins", robots: { index: false, follow: false } };

// Signed in, but not as an admin of a church.
export default function NoAccessPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f7f7f6] px-6 text-center">
      <ForceLight />
      <Logo href="/" variant="header" className="h-[20.4px]" />
      <span className="mt-8 grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">
        <ShieldAlert size={24} />
      </span>
      <h1 className="mt-4 text-xl font-bold">This is for church admins</h1>
      <p className="mt-1 max-w-sm text-sm leading-snug text-muted">Your account isn&apos;t an admin of a church. Ask one of your church&apos;s admins if you need access.</p>
      <a href="/auth/signout" className="mt-5 text-sm underline underline-offset-4">
        Sign out
      </a>
    </main>
  );
}
