// The Kimi model everything asks (sermon points and titles, verse checks,
// summaries, song search). On 2026-12-31 Moonshot withdrew kimi-k2.6 and every
// call failed through that evening's services. Flash answers these prompts as
// quickly, still without its thinking step when that's turned off.
const MODEL = "kimi-k3.2-flash";
/** Withdrawn: a setting that still names one is passed over. */
const WITHDRAWN = /^kimi-k2\b/;

export const kimiModel = (setting: string | undefined) => {
  const named = setting?.trim();
  return named && !WITHDRAWN.test(named) ? named : MODEL;
};
