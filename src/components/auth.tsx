import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { ThemeToggle } from "./theme";
import { Logo } from "./ui";

// Auth pages laid out after parloa.com's sign-in: a white card 400 px wide
// with square corners on a plain page (no background picture), the logo
// small at the top left, a light title, outlined fields with their label
// sitting in the outline, and full-width square buttons, 52 px tall.
// The fields and buttons take that look only inside the card (.auth-card),
// so the same pieces elsewhere (Settings) keep theirs.

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  head,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  head?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-12">
      {head}
      <div className="auth-card w-full max-w-[400px] bg-bg px-6 pt-7 pb-7 sm:px-10 sm:pt-10 sm:pb-10">
        <Logo variant="header" className="h-6" />
        <h1 className="mt-[18px] text-[21px] leading-normal font-normal">{title}</h1>
        {subtitle && <p className="mt-4 text-sm leading-normal text-muted">{subtitle}</p>}
        {/* Parloa's spacing: 24 px logo to title, 16 to the line, 26 to the form. */}
        <div className="mt-[26px]">{children}</div>
        {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
      </div>
      <div className="mt-6 flex w-full max-w-[400px] items-center justify-between px-1 text-sm text-muted">
        <Link href="/" className="inline-flex items-center gap-1.5 hover:text-ink">
          <ArrowLeft size={15} /> {APP_NAME}
        </Link>
        <ThemeToggle />
      </div>
    </main>
  );
}

export function AuthField({
  label,
  hint,
  action,
  className = "",
  ...props
}: React.ComponentProps<"input"> & { label: string; hint?: string; action?: ReactNode }) {
  return (
    // In the sign-in card the label rests inside the field and floats up into
    // its outline on focus (globals.css, .auth-field); elsewhere it sits above.
    <label className="auth-field block">
      <span className="flex items-baseline justify-between">
        <span className="auth-field-label text-[15px] font-medium">{label}</span>
        {action && <span className="auth-field-action">{action}</span>}
      </span>
      <input
        {...props}
        // A placeholder is needed to tell an empty field from a filled one.
        placeholder={props.placeholder ?? " "}
        className={`mt-2 block h-12 w-full rounded-full bg-surface-2 px-5 text-[15px] text-ink outline-none transition placeholder:text-faint focus:ring-2 focus:ring-ink/80 ${className}`}
      />
      {hint && <span className="mt-2 block px-1 text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function AuthButton({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" }) {
  // In the card: black (the primary) or outlined, square, 52 px, as on parloa.com.
  const styles =
    variant === "primary"
      ? "bg-accent-fill text-on-accent hover:brightness-105 in-[.auth-card]:bg-ink in-[.auth-card]:text-bg in-[.auth-card]:hover:brightness-100 in-[.auth-card]:hover:opacity-90"
      : "bg-surface-2 text-ink hover:bg-surface-3 in-[.auth-card]:border-[0.8px] in-[.auth-card]:border-line-strong in-[.auth-card]:bg-bg in-[.auth-card]:hover:bg-surface in-[.auth-card]:text-base";
  return (
    <button
      {...props}
      className={`inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-semibold transition active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50 in-[.auth-card]:h-[52px] in-[.auth-card]:rounded-[4px] in-[.auth-card]:text-sm in-[.auth-card]:font-normal ${styles} ${className}`}
    />
  );
}

/** Google's "G", in its own colours as their brand rules require. */
export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z" />
    </svg>
  );
}

/**
 * Google sign-in is shown only once it is switched on in Supabase
 * (Authentication > Providers > Google) and NEXT_PUBLIC_GOOGLE_AUTH=1.
 */
export const googleAuthEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1";

