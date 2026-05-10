import * as React from "react";

interface AuthFormShellProps {
  /** Tiny mono caption above the title — e.g. "Sign in" or "Verification". */
  eyebrow: string;
  /** Big visible title for the current step. */
  title: string;
  /** Optional one-liner explainer. */
  description?: React.ReactNode;
  /** The Clerk Elements form fields + actions go here. */
  children: React.ReactNode;
  /** Optional bottom-of-card link row (e.g. "Don't have an account?"). */
  footer?: React.ReactNode;
}

/**
 * Consistent visual chrome for every Clerk Elements step on both /sign-in and
 * /sign-up. Removes the per-step shadcn <Card> in favor of a single quiet
 * panel that matches the landing's typography rhythm.
 *
 * - eyebrow:     mono uppercase, muted — the same caption used on landing sections
 * - title:       semibold, tight tracking — same scale as landing sub-heads
 * - description: muted body, leading-relaxed
 *
 * The shell is purely presentational; it knows nothing about Clerk and never
 * interferes with form state.
 */
export function AuthFormShell({
  eyebrow,
  title,
  description,
  children,
  footer,
}: AuthFormShellProps) {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          {eyebrow}
        </p>
        <h1 className="text-balance text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        {description ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </header>

      <div className="space-y-4">{children}</div>

      {footer ? (
        <footer className="border-t border-border/60 pt-4 text-center">
          {footer}
        </footer>
      ) : null}
    </div>
  );
}

export default AuthFormShell;
