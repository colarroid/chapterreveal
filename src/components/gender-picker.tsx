"use client";

import { Dropdown } from "./dropdown";

export type Gender = "male" | "female" | "unspecified";

const OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "unspecified", label: "Rather not say" },
];

export const GENDER_LABEL: Record<Gender, string> = { male: "Male", female: "Female", unspecified: "Rather not say" };

/** A dropdown. Sign-up and a member's settings both use it; on sign-up its empty state is its label, like the fields around it. */
export function GenderPicker({ value, onChange }: { value: Gender | ""; onChange: (gender: Gender) => void }) {
  return (
    <div className="gender-picker">
      <span className="gender-picker-label mb-1.5 block text-sm font-bold">Gender</span>
      <Dropdown ariaLabel="Gender" placeholder="Gender" required value={value} onChange={(v) => onChange(v as Gender)} options={OPTIONS} className="h-11 w-full text-[15px]" />
    </div>
  );
}
