"use client";

import { useRef } from "react";

export const CODE_LENGTH = 6;

/** Only the digits of what was typed or pasted, as many as fit. */
export const codeDigits = (text: string) => text.replace(/\D/g, "").slice(0, CODE_LENGTH);

// A sign-in code, one box a digit. Typing moves along, Backspace moves back, and
// pasting or a phone's suggested code fills them all. The last digit submits.
export function CodeBoxes({ value, onChange, onComplete, disabled }: { value: string; onChange: (code: string) => void; onComplete: (code: string) => void; disabled?: boolean }) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  function fill(from: number, text: string) {
    const digits = codeDigits(text);
    if (!digits) return;
    const next = codeDigits(value.slice(0, from) + digits + value.slice(from + digits.length));
    onChange(next);
    boxes.current[Math.min(next.length, CODE_LENGTH - 1)]?.focus();
    if (next.length === CODE_LENGTH) onComplete(next);
  }

  function clear(at: number) {
    // Digits stay together: clearing one takes the ones after it too.
    onChange(value.slice(0, at));
    boxes.current[at]?.focus();
  }

  return (
    <div role="group" aria-label="Sign-in code" className="grid grid-cols-6 gap-2">
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          aria-label={`Digit ${i + 1} of ${CODE_LENGTH}`}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={i === 0}
          disabled={disabled}
          value={value[i] ?? ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            if (e.target.value) fill(Math.min(i, value.length), e.target.value);
            else clear(i);
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !value[i] && i > 0) {
              e.preventDefault();
              clear(i - 1);
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            fill(0, e.clipboardData.getData("text"));
          }}
          className="h-14 w-full min-w-0 rounded-md border border-line-strong bg-bg text-center text-xl font-semibold text-ink tabular-nums outline-none focus:border-ink disabled:opacity-60"
        />
      ))}
    </div>
  );
}
