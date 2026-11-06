// How strong a new password is, for the meter under the field. Fair or better
// can be used: long enough, with some variety, and not an obvious one.

export type Strength = "weak" | "fair" | "strong";

export const MIN_PASSWORD = 8;

const COMMON = ["password", "passw0rd", "12345678", "123456789", "1234567890", "qwerty", "qwertyui", "iloveyou", "jesus", "jesuslovesme", "reedark", "letmein", "welcome", "abc12345", "00000000", "11111111"];

/** `personal`: the person's name and email, which make a weak password. */
export function passwordStrength(password: string, personal: string[] = []): Strength {
  if (password.length < MIN_PASSWORD) return "weak";
  const lower = password.toLowerCase();
  if (COMMON.some((c) => lower.includes(c))) return "weak";
  if (new Set(lower).size < 5) return "weak";
  const own = personal.map((p) => p.trim().toLowerCase().split("@")[0]).filter((p) => p.length >= 3);
  if (own.some((p) => lower.includes(p))) return "weak";
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(password)).length;
  if (kinds < 2 && password.length < 16) return "weak";
  return (kinds >= 3 && password.length >= 10) || password.length >= 16 ? "strong" : "fair";
}
