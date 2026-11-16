"use client";

import { UserPlus, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isConsolePath } from "./(consoles)/active";
import { isListening } from "./(consoles)/scriptures/use-live-service";

// A church's admin, the only person on its team: a gentle nudge to invite
// the rest of the media team, so they sign in with an invite instead of
// setting the church up again (how CLC Maryland and Sons of God is Zion
// ended up on ReedArk twice). On the consoles only, never during a
// service, a little after the console has opened, and gone for two weeks
// once dismissed. Settings, Media team, has the invites.

const DISMISS_FOR_MS = 14 * 24 * 60 * 60_000;
const AFTER_MS = 4000;
const key = (churchId: string) => `reedark.invite-team.${churchId}`;

export function InviteTeam({ churchId, churchName }: { churchId: string; churchName: string }) {
  const inConsole = isConsolePath(usePathname());
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!inConsole) return;
    try {
      const at = Number(localStorage.getItem(key(churchId)));
      if (at && Date.now() - at < DISMISS_FOR_MS) return;
    } catch {}
    const check = () => setShow(!isListening());
    const first = setTimeout(check, AFTER_MS);
    const every = setInterval(check, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [inConsole, churchId]);

  if (!inConsole || !show) return null;
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(key(churchId), String(Date.now()));
    } catch {}
  };
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div className="flex items-center gap-2.5 rounded-full bg-ink py-2 pr-2 pl-3 text-sm text-bg shadow-pop">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-bg/15">
          <UserPlus size={15} />
        </span>
        <span>Invite your media team to {churchName}, so they can sign in too.</span>
        <a
          href="/settings#team"
          target="reedark-settings"
          onClick={dismiss}
          className="rounded-full bg-accent-fill px-4 py-1.5 font-bold whitespace-nowrap text-on-accent"
        >
          Invite
        </a>
        <button type="button" onClick={dismiss} aria-label="Not now" className="grid h-8 w-8 place-items-center rounded-full text-bg/70 hover:text-bg">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
