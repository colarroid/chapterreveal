// The way to an output link on another network, for a video played from the
// computer (link-video.ts). On the church's own network the two computers
// connect directly and none of this is used. Otherwise a relay (Cloudflare
// TURN) passes the video between them: it stays encrypted from one to the
// other, so the relay can't see it, and nothing is stored. Without the
// relay's key set, there's no backup and only the same network works.

export interface VideoRoute {
  /** For the console only: these carry a short-lived password for the relay. */
  servers: { urls: string[]; username?: string; credential?: string }[];
  /** For the output too: how it finds its own address on the internet (no password). */
  stun: string[];
}

export const NO_ROUTE: VideoRoute = { servers: [], stun: [] };

/** How long the relay's password works: longer than any video in a service. */
export const ROUTE_TTL_S = 6 * 60 * 60;

/** The usual port, and the one networks that block everything else leave open. More only makes the browser slower to start. */
const WANTED = [/^turn:[^?]+:3478\?transport=udp$/, /^turns:[^?]+:443\?transport=tcp$/];

/** Only what's needed from the relay's list; nothing if it isn't one. */
export function pickRoute(answer: unknown): VideoRoute {
  const list = (answer as { iceServers?: unknown } | null)?.iceServers;
  if (!Array.isArray(list)) return NO_ROUTE;
  let stun: string[] = [];
  const servers: VideoRoute["servers"] = [];
  for (const s of list as { urls?: unknown; username?: unknown; credential?: unknown }[]) {
    const urls = (Array.isArray(s?.urls) ? s.urls : [s?.urls]).filter((u): u is string => typeof u === "string");
    stun = stun.length ? stun : cleanStun(urls);
    const turn = urls.filter((u) => WANTED.some((w) => w.test(u)));
    if (turn.length && typeof s.username === "string" && typeof s.credential === "string") servers.push({ urls: turn, username: s.username, credential: s.credential });
  }
  if (!servers.length) return NO_ROUTE;
  return { servers: stun.length ? [{ urls: stun }, ...servers] : servers, stun };
}

/** Addresses an output may be told to ask: one, and never a relay. */
export const cleanStun = (urls: unknown): string[] => (Array.isArray(urls) ? urls.filter((u): u is string => typeof u === "string" && /^stun:[\w.-]+(:\d+)?$/.test(u)).slice(0, 1) : []);
