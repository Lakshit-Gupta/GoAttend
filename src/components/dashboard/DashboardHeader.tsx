import * as React from "react";

import { StatusPill, type StatusTone } from "@/components/dashboard/StatusPill";

interface DashboardHeaderProps {
  /** Page-level eyebrow caption. */
  eyebrow: string;
  /** Page-level title. */
  title: string;
  /** Optional one-liner explainer below the title. */
  description?: string;
  /** Optional right-hand status pill. */
  status?: { label: string; tone?: StatusTone };
}

/**
 * Server-renderable, slim page header for secondary dashboard surfaces (e.g.
 * future settings sub-pages). The primary `/dashboard` route uses the larger
 * `HeroPanel` instead.
 *
 * Same typography rhythm as the landing page — mono eyebrow, semibold tight
 * title, muted body. The status pill is delegated to the shared `StatusPill`
 * so colour tones stay consistent across light / dark mode.
 */
export function DashboardHeader({
  eyebrow,
  title,
  description,
  status,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          {eyebrow}
        </p>
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {status ? (
        <StatusPill label={status.label} tone={status.tone ?? "muted"} />
      ) : null}
    </div>
  );
}

export default DashboardHeader;
