// A guard on this browser's sign-in refreshes, so no tab can ever flood
// Supabase's sign-in service again.
//
// On 15 November 2026 a projector window held a copy of a sign-in that
// Supabase no longer had. Every reconnect and poll sent it back: over 4,000
// refreshes in 20 minutes, until Supabase blocked the church's address, and
// everyone else on that mobile network with it, for "too many requests".
//
// Wrapped around the browser client's fetch, the guard sees every refresh
// before it leaves and every answer as it comes back:
//
// - A sign-in Supabase said is gone (its refresh token not found, already
//   used, its session ended) is never sent again, from this tab or any
//   other: the answer comes from here, and the tab signs out as it would
//   have anyway (the console then says so; see session-watch).
// - "Too many requests" pauses refreshing for a minute, in every tab. The
//   sign-in is kept: the answer the library gets back is a 503, which it
//   treats as "try again later", where a 429 would sign the tab out.
// - Whatever else goes wrong, a tab sends at most a few refreshes a minute.
//
// Refreshes a healthy tab makes (one an hour) never come near any of this.
//
// The tokens themselves are never stored: only a short fingerprint of the
// dead ones, so other tabs can recognise them.

const REFRESH_PATH = /\/auth\/v1\/token\?(?:.*&)?grant_type=refresh_token(?:&|$)/;
/** Supabase's answers that mean the sign-in is gone for good. */
const DEAD = new Set(["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired"]);
/** After "too many requests", no refreshes for this long. */
export const PAUSE_MS = 60_000;
/** At most this many refreshes leave one tab in BURST_MS. */
export const BURST = 4;
export const BURST_MS = 60_000;
/** Dead sign-ins remembered for this long (no refresh token lives longer unused). */
const DEAD_FOR_MS = 7 * 24 * 60 * 60_000;
const MAX_DEAD = 20;

const STORE_KEY = "reedark.auth.refresh-guard";

/** What every tab shares (localStorage); a plain object where there's no storage. */
export interface GuardStore {
  get(): string | null;
  set(value: string): void;
}

interface Shared {
  /** Fingerprint of a dead refresh token -> when it was found dead. */
  dead: Record<string, number>;
  /** No refreshes before this time. */
  pausedUntil: number;
}

export function localGuardStore(): GuardStore {
  let memory: string | null = null;
  return {
    get() {
      try {
        return localStorage.getItem(STORE_KEY);
      } catch {
        return memory;
      }
    },
    set(value) {
      memory = value;
      try {
        localStorage.setItem(STORE_KEY, value);
      } catch {
        // Private mode or storage blocked: this tab still remembers.
      }
    },
  };
}

/** FNV-1a: a fingerprint to recognise a token by, not to keep it. */
export function fingerprint(token: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}.${token.length}`;
}

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The answer for a sign-in known to be gone: what Supabase would say, without asking it. */
const goneAnswer = () => json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found (known here; not sent)" });
/** "Try again later": the library keeps the sign-in and retries on its next tick. */
const laterAnswer = () => json(503, { code: 503, error_code: "refresh_paused", msg: "Sign-in refresh paused after too many attempts; trying again shortly" });

function refreshTokenOf(body: BodyInit | null | undefined): string | null {
  if (typeof body !== "string") return null;
  try {
    const t = (JSON.parse(body) as { refresh_token?: unknown }).refresh_token;
    return typeof t === "string" && t ? t : null;
  } catch {
    return null;
  }
}

export interface RefreshGuardOptions {
  fetch: typeof fetch;
  store?: GuardStore;
  now?: () => number;
}

/** A fetch for the Supabase browser client that guards its sign-in refreshes. */
export function guardRefreshes({ fetch: base, store = localGuardStore(), now = Date.now }: RefreshGuardOptions): typeof fetch {
  const sent: number[] = [];

  const read = (): Shared => {
    try {
      const s = JSON.parse(store.get() ?? "") as Partial<Shared>;
      return { dead: s.dead && typeof s.dead === "object" ? s.dead : {}, pausedUntil: Number(s.pausedUntil) || 0 };
    } catch {
      return { dead: {}, pausedUntil: 0 };
    }
  };
  const write = (change: (s: Shared) => void) => {
    const s = read();
    change(s);
    const cutoff = now() - DEAD_FOR_MS;
    const kept = Object.entries(s.dead)
      .filter(([, at]) => at > cutoff)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_DEAD);
    store.set(JSON.stringify({ dead: Object.fromEntries(kept), pausedUntil: s.pausedUntil }));
  };

  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!REFRESH_PATH.test(url)) return base(input, init);

    const token = refreshTokenOf(init?.body);
    const id = token ? fingerprint(token) : null;
    const shared = read();
    const t = now();
    if (id && shared.dead[id]) return goneAnswer();
    if (t < shared.pausedUntil) return laterAnswer();
    while (sent.length && sent[0] <= t - BURST_MS) sent.shift();
    if (sent.length >= BURST) return laterAnswer();
    sent.push(t);

    const res = await base(input, init);
    if (res.status === 429) {
      write((s) => (s.pausedUntil = Math.max(s.pausedUntil, now() + PAUSE_MS)));
      return laterAnswer();
    }
    if (res.status >= 400 && res.status < 500 && id) {
      const code = await res
        .clone()
        .json()
        .then((b: { error_code?: string }) => b?.error_code ?? "")
        .catch(() => "");
      if (DEAD.has(code)) write((s) => (s.dead[id] = now()));
    }
    return res;
  };
}
