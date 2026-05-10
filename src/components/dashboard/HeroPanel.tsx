import * as React from "react";
import Link from "next/link";
import { LifeBuoy } from "lucide-react";

import { StatusPill, type StatusTone } from "@/components/dashboard/StatusPill";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface HeroPanelProps {
  /** Signed-in user's email — used to derive the friendly name shown in the title. */
  email: string | null;
  /** Status pill state. */
  status: { label: string; tone: StatusTone };
  /** When the OAuth refresh token was last issued — drives the "refreshed Xh ago" meta line. */
  refreshIssuedAt: Date | null;
}

/**
 * Build a tiny relative-time string ("just now", "12m ago", "4h ago", "3d ago")
 * for the refresh-token timestamp meta line. We never render absolute dates here
 * — the idea is to communicate "this is healthy" without leaking an exact UTC.
 */
function timeAgo(date: Date | null): string | null {
  if (!date) return null;
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

/**
 * Hero status panel — the flagship element at the top of the signed-in
 * dashboard. Replaces the previous text-only `DashboardHeader` and acts as a
 * confidence-builder ("yes, the automation is alive, and here's proof").
 *
 * Visual rhythm:
 *   - subtle radial backdrop, mirroring the landing hero but quieter
 *   - mono eyebrow caption ("Welcome back")
 *   - large semibold title with the user's friendly name + status pill
 *   - one-line meta describing token freshness (or a paired/unpaired hint)
 *   - quiet "Help" link in the top-right with a tooltip
 */
export function HeroPanel({ email, status, refreshIssuedAt }: HeroPanelProps) {
  const friendlyName = React.useMemo(() => {
    if (!email) return "there";
    const handle = email.split("@")[0] ?? email;
    // Split on common separators so "first.last" → "first"
    const first = handle.split(/[._-]/).filter(Boolean)[0] ?? handle;
    return first.charAt(0).toUpperCase() + first.slice(1);
  }, [email]);

  const ago = timeAgo(refreshIssuedAt);

  // Compose the meta line below the headline. We try to make it feel
  // operational (this is a control panel, not a marketing page).
  const metaLine = React.useMemo(() => {
    if (status.tone === "ok") {
      if (ago) {
        return `Pair token rotates automatically — last refreshed ${ago}.`;
      }
      return "Pair token rotates automatically in the background.";
    }
    if (status.tone === "warn") {
      return "One-time pair below to enable automated attendance.";
    }
    return "Loading your account state…";
  }, [status.tone, ago]);

  return (
    <section
      aria-labelledby="dashboard-hero-title"
      className="relative isolate overflow-hidden rounded-2xl border border-border/60 bg-card/40 px-6 py-8 sm:px-10 sm:py-10"
    >
      {/* Subtle radial backdrop — quieter than the landing hero so it doesn't
          dominate. Kept inside the panel so it doesn't bleed into the rest of
          the page. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background:radial-gradient(80%_80%_at_50%_0%,oklch(0.4_0_0/0.10),transparent_60%)] dark:[background:radial-gradient(80%_80%_at_50%_0%,oklch(0.7_0_0/0.06),transparent_60%)]"
      />

      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Welcome back
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <h1
              id="dashboard-hero-title"
              className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {friendlyName}
            </h1>
            <StatusPill label={status.label} tone={status.tone} pulse />
          </div>

          <p className="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground">
            {metaLine}
          </p>

          {email ? (
            <p className="font-mono text-[11px] text-muted-foreground/80">
              {email}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href="/#how"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase transition-colors hover:bg-background hover:text-foreground"
                  aria-label="How it works"
                >
                  <LifeBuoy className="h-3 w-3" aria-hidden />
                  Help
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                Refresher on the pair flow
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </section>
  );
}

export default HeroPanel;
