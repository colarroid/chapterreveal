"use client";

export type Gender = "male" | "female";

const OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

/** Two choices side by side. Sign-up and a member's settings both use it. */
export function GenderPicker({ value, onChange }: { value: Gender | ""; onChange: (gender: Gender) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-bold">Gender</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {OPTIONS.map((o) => (
          <label key={o.value} className={`flex h-11 cursor-pointer items-center justify-center rounded-md text-[15px] font-semibold ring-1 transition has-[:focus-visible]:ring-2 ${value === o.value ? "bg-accent-fill/10 ring-accent-fill" : "ring-line-strong hover:bg-surface-2"}`}>
            <input type="radio" name="gender" required className="sr-only" value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
