import * as React from "react";

import { cn } from "@/lib/utils";

interface SectionCardProps {
  /** Mono-cap eyebrow above the title. */
  eyebrow: string;
  /** Section title. */
  title: string;
  /** Optional one-liner explainer. */
  description?: string;
  /** Optional right-aligned slot in the header (e.g. a status badge or count). */
  action?: React.ReactNode;
  /** Section content. */
  children: React.ReactNode;
  /** Extra classes for the outer card surface. */
  className?: string;
}

/**
 * Server-renderable, calm card wrapper for dashboard sections. Same eyebrow /
 * title rhythm as the landing page so the dashboard reads like a continuation
 * of the marketing surface — just with operational content inside instead of
 * a hero.
 *
 * Built on plain `div` (not the shadcn `Card`) because we wanted full control
 * over header-vs-content spacing without fighting `Card`'s baked-in `gap-6`,
 * which produced extra vertical air on the dashboard.
 */
export function SectionCard({
  eyebrow,
  title,
  description,
  action,
  children,
  className,
}: SectionCardProps) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border/60 bg-card/40",
        "transition-colors hover:bg-card/60",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-4 border-b border-border/60 px-6 py-5">
        <div className="space-y-1">
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            {eyebrow}
          </p>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className="px-6 py-6">{children}</div>
    </section>
  );
}

export default SectionCard;
