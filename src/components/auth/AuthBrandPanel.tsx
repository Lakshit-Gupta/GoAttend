import Link from "next/link";
import { ArrowLeft, ScanLine } from "lucide-react";

/**
 * Quiet brand panel that occupies the left half of the auth split-screen on
 * desktop, and collapses to a slim header strip on mobile. Visual language
 * matches the landing page: monochrome, mono caption, calm tagline, no
 * institution / creator names anywhere.
 */
export function AuthBrandPanel() {
  return (
    <aside
      className="relative flex min-h-[12rem] flex-col justify-between overflow-hidden border-b border-border/60 bg-card/40 p-6 lg:min-h-screen lg:border-r lg:border-b-0 lg:p-10"
      aria-label="About attend"
    >
      {/* Subtle radial glow — same recipe as the landing hero, scoped here so
          the auth screen feels like the same room. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background:radial-gradient(60%_50%_at_30%_30%,oklch(0.4_0_0/0.18),transparent_60%)] dark:[background:radial-gradient(60%_50%_at_30%_30%,oklch(0.7_0_0/0.08),transparent_60%)]"
      />

      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2 text-foreground transition-opacity hover:opacity-80"
          aria-label="Home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-foreground text-background">
            <ScanLine className="h-4 w-4" aria-hidden />
          </span>
          <span className="font-mono text-sm font-medium tracking-tight">
            attend
          </span>
        </Link>

        <Link
          href="/"
          className="hidden items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground sm:inline-flex lg:hidden"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden />
          Back
        </Link>
      </div>

      <div className="hidden max-w-md space-y-6 lg:block">
        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          A quieter way in
        </p>
        <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
          Your class scans once.
          <br />
          <span className="text-muted-foreground">
            Everyone gets marked present.
          </span>
        </h2>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
          Pair your portal once via a browser bookmark. From then on, attendance
          happens quietly in the background — no extension, no install, no
          password sharing.
        </p>
      </div>

      <div className="hidden lg:block">
        <p className="font-mono text-xs text-muted-foreground/80">
          Class time should be for learning, or for ignoring the lecture in
          peace.
        </p>
      </div>
    </aside>
  );
}

export default AuthBrandPanel;
