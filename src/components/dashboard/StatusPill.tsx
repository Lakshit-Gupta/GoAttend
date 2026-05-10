import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Tone tokens used across the dashboard for status indicators.
 *
 * - `ok`     — paired / connected / active. Calm emerald.
 * - `warn`   — waiting / pending / not paired. Calm amber.
 * - `muted`  — inactive / off / unknown. Border + muted text.
 *
 * All three resolve via shadcn/Tailwind tokens so they work in light AND dark
 * mode without hard-coded `text-*-800` style classes. The colour is communicated
 * primarily through the dot — the surface stays neutral so it doesn't fight the
 * monochrome landing aesthetic.
 */
export type StatusTone = "ok" | "warn" | "muted";

interface StatusPillProps {
  /** Short label, e.g. "Connected", "Not paired", "Active". */
  label: string;
  /** Visual tone — drives the dot colour and a subtle background tint. */
  tone?: StatusTone;
  /** When `ok`, optionally render a soft pulsing halo around the dot. */
  pulse?: boolean;
  /** Extra classes (rare — most layout should live on the parent slot). */
  className?: string;
}

const toneStyles: Record<StatusTone, { surface: string; text: string; dot: string; halo: string }> = {
  ok: {
    surface: "bg-emerald-500/10 border-emerald-500/20",
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    halo: "bg-emerald-500/40",
  },
  warn: {
    surface: "bg-amber-500/10 border-amber-500/20",
    text: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
    halo: "bg-amber-500/40",
  },
  muted: {
    surface: "bg-muted border-border",
    text: "text-muted-foreground",
    dot: "bg-muted-foreground/60",
    halo: "bg-muted-foreground/30",
  },
};

/**
 * Tiny status indicator — coloured dot + monospaced label inside a soft pill.
 *
 * Used both at the top of the dashboard hero (`Connected` / `Not paired`) and
 * inside the Account section (`Active` / `Waiting` / `Inactive`).
 */
export function StatusPill({
  label,
  tone = "muted",
  pulse = false,
  className,
}: StatusPillProps) {
  const styles = toneStyles[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1",
        "font-mono text-[10px] tracking-wider uppercase",
        styles.surface,
        styles.text,
        className,
      )}
      role="status"
    >
      <span className="relative flex h-1.5 w-1.5">
        {pulse && tone === "ok" ? (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              styles.halo,
            )}
            aria-hidden
          />
        ) : null}
        <span
          className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", styles.dot)}
          aria-hidden
        />
      </span>
      {label}
    </span>
  );
}

export default StatusPill;
