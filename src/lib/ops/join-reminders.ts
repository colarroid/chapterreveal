// Join requests nobody answers (migration 0077): the church's admins are
// emailed when it's made (api/join-request); still waiting after two days,
// they're reminded once; still waiting after a week, ReedArk is told, to
// step in. A church whose only admin has gone quiet otherwise keeps
// someone out for good: RCCG Gethsemane's request (2026-12-13) went to an
// admin last seen six weeks before. Sent with the daily emails
// (api/cron/sermon-reminders, migration 0121).

const DAY_MS = 86_400_000;
/** Still waiting this long: the admins are reminded, once. */
export const REMIND_AFTER_MS = 2 * DAY_MS;
/** Still waiting this long: ReedArk is told, once. */
export const ESCALATE_AFTER_MS = 7 * DAY_MS;

export interface Waiting {
  created_at: string;
  reminded_at: string | null;
  escalated_at: string | null;
  /** How many of the church's admins have an email address to send to. */
  adminEmails: number;
}

/** What's due for a request still waiting. With no admin to email, ReedArk is told at once. */
export function joinActions(w: Waiting, now: number): { remind: boolean; escalate: boolean } {
  const age = now - Date.parse(w.created_at);
  if (!Number.isFinite(age)) return { remind: false, escalate: false };
  const remind = !w.reminded_at && w.adminEmails > 0 && age >= REMIND_AFTER_MS;
  const escalate = !w.escalated_at && (w.adminEmails === 0 || age >= ESCALATE_AFTER_MS);
  return { remind, escalate };
}
