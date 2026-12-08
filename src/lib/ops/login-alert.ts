// The hourly sign-in check (api/cron/login-alert): what in a sample of
// Supabase's sign-in logs (15 minutes of each hour) is worth an email to ReedArk's owner.
//
// On 15 November 2026 one browser sent a dead sign-in back over 8,000 times
// in half an hour. Supabase blocked its address, and that address was a
// Nigerian mobile network's, shared by many phones and laptops: churches
// that hadn't even opened ReedArk couldn't sign in. Nobody knew until a
// church said so.

/** One row of the log query: requests of one kind from one address. */
export interface AuthRow {
  path: string;
  code: string;
  ip: string;
  n: number;
  first: string;
  last: string;
}

export interface Finding {
  /** Stable, for not sending the same alert every hour. */
  key: string;
  what: string;
  rows: AuthRow[];
}

export const AUTH_SQL = `select JSONExtractString(event_message,'path') as path, JSONExtractString(event_message,'error_code') as code, JSONExtractString(event_message,'remote_addr') as ip, count(*) as n, min(timestamp) as first, max(timestamp) as last from logs where source='auth_logs' and JSONExtractString(event_message,'path') in ('/token','/signup','/otp','/recover','/verify','/magiclink') group by path, code, ip order by n desc limit 200`;

const sum = (rows: AuthRow[]) => rows.reduce((a, r) => a + Number(r.n), 0);
const byIp = (rows: AuthRow[]) => {
  const m = new Map<string, AuthRow[]>();
  for (const r of rows) m.set(r.ip, [...(m.get(r.ip) ?? []), r]);
  return m;
};

/**
 * What crossed a line in the rows. The lines are per hour; `share` is the
 * part of an hour the rows cover (the check reads 15 minutes of each hour,
 * to read less of Supabase's logs), and the lines shrink with it.
 */
export function findings(rows: AuthRow[], share = 1): Finding[] {
  const out: Finding[] = [];
  const check = (key: string, what: string, match: (r: AuthRow) => boolean, perHour: number, perIpPerHour: number) => {
    const total = Math.ceil(perHour * share);
    const perIp = Math.ceil(perIpPerHour * share);
    const hit = rows.filter(match);
    const ips = [...byIp(hit)].filter(([, r]) => sum(r) >= perIp);
    if (sum(hit) >= total) out.push({ key, what, rows: hit.slice(0, 8) });
    else for (const [ip, r] of ips) out.push({ key: `${key}|${ip}`, what, rows: r });
  };
  check("passwords", "Many wrong passwords", (r) => r.code === "invalid_credentials", 30, 10);
  check("signups", "Many sign-ups", (r) => r.path === "/signup", 15, 5);
  check("limited", "People are being blocked from signing in (rate limited)", (r) => r.code === "over_request_rate_limit", 50, 50);
  check("loop", "A browser stuck sending a dead sign-in again and again", (r) => r.code === "refresh_token_not_found", Infinity, 200);
  check("codes", "Many reset codes or sign-in links asked for", (r) => r.path === "/recover" || r.path === "/otp", Infinity, 20);
  return out;
}

/** Looks like someone trying to get in, or like a stuck browser or blocked church. */
export function verdict(f: Finding[]): string {
  const attack = f.some((x) => x.key.startsWith("passwords") || x.key.startsWith("signups") || x.key.startsWith("codes"));
  return attack
    ? "This looks like someone trying to get in or flooding sign-ups. Check the addresses; a rate limit in Supabase will slow them."
    : "This looks like a stuck browser or a church being rate limited, not an attack. Churches on that address may not be able to sign in.";
}
