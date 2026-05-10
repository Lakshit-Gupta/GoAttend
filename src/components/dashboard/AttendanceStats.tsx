"use client";

import * as React from "react";

import { StatusPill, type StatusTone } from "@/components/dashboard/StatusPill";
import { cn } from "@/lib/utils";

/**
 * AttendanceStats — "Where you stand" section on the signed-in dashboard.
 *
 * Renders one row per subject the student is enrolled in, with a percentage
 * pill and a "bunks left" counter answering the only question students ever
 * actually ask: "how many more classes can I miss before I drop below 75%?".
 *
 * Data shape comes from /api/attendance-stats (Vercel proxy → Lambda
 * GetAttendanceStats). The Lambda hard-codes the target at 0.75 today; we
 * read `targetPct` from the response so a future per-user override flows
 * through without a frontend change.
 *
 * UX states (in order of likelihood):
 *   1. Loading → 3 skeleton rows so the section doesn't pop in/out
 *   2. Success with rows → table
 *   3. Success but empty `stats` → friendly "no class data yet" empty state
 *      (covers brand-new pairs, non-broadcast users, mid-vacation students)
 *   4. Error → quiet retry-friendly message; we don't surface raw errors
 *
 * Stays a client component because the API is per-user and we need a
 * useEffect-driven fetch lifecycle. The dashboard page itself is a server
 * component; this is mounted as a leaf so it doesn't infect the parent.
 *
 * No SWR dependency — vanilla useEffect + useState + a tab-focus listener
 * keeps the component self-contained and avoids adding a runtime dep just
 * for one fetch.
 */

interface SubjectStats {
  subId: string;
  subName: string;
  totalPeriods: number;
  marked: number;
  /** 0–100. */
  percentage: number;
  /** Floored integer; 0 when already below target. */
  bunksLeft: number;
}

interface AttendanceStatsResponse {
  stats: SubjectStats[];
  /** 0–1, e.g. 0.75 for the standard 75% rule. */
  targetPct: number;
}

type FetchState =
  | { kind: "loading" }
  | { kind: "ok"; data: AttendanceStatsResponse }
  | { kind: "error"; message: string };

/**
 * Map a percentage to a StatusPill tone.
 *   < target            → warn  (amber, the calm "needs attention" tone)
 *   target ≤ p < target+10 → muted (you're above but in the squishy band)
 *   target+10 ≤ p       → ok    (emerald, "you're set")
 *
 * targetPct is in [0, 1]; we work in percentage points internally because
 * that's what students think in.
 */
function toneForPercentage(percentage: number, targetPct: number): StatusTone {
  const target = targetPct * 100;
  if (percentage < target) return "warn";
  if (percentage < target + 10) return "muted";
  return "ok";
}

/**
 * Format the bunks-left counter into the human phrase shown next to each row.
 * 0 collapses to "no room" so we don't write "0 left" and lull anyone into
 * thinking they have one more in the bank.
 */
function bunksLeftLabel(n: number): string {
  if (n <= 0) return "no room";
  if (n === 1) return "1 left";
  return `${n} left`;
}

/**
 * Single skeleton row used during loading. Three of these stack so the
 * section reserves the right amount of vertical space and the rest of the
 * page doesn't reflow when the data arrives.
 */
function SkeletonRow() {
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg border border-border/40 bg-background/30 px-4 py-3">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted/60" />
        <div className="h-2 w-1/3 animate-pulse rounded bg-muted/40" />
      </div>
      <div className="h-5 w-12 animate-pulse rounded-full bg-muted/60" />
    </li>
  );
}

/**
 * Single subject row. Tappable in the future (per-period history) but for now
 * the row is non-interactive — keeping the markup `<li>` instead of `<button>`
 * so we don't promise affordance we haven't built yet.
 */
function SubjectRow({
  stats,
  targetPct,
}: {
  stats: SubjectStats;
  targetPct: number;
}) {
  const tone = toneForPercentage(stats.percentage, targetPct);
  const bunksLabel = bunksLeftLabel(stats.bunksLeft);

  // Rounded to 1 decimal so the pill stays a stable width across renders.
  // We never round to 0 because "75.0%" reads stronger than "75%" for the
  // numeric-trust audience.
  const pctText = `${stats.percentage.toFixed(1)}%`;

  // Progress bar width clamps to [0, 100] in case the upstream defensive
  // clamp ever slips. The bar fill mirrors the pill tone so the eye reads
  // both elements as one signal.
  const barPct = Math.max(0, Math.min(100, stats.percentage));
  const barFillClass =
    tone === "warn"
      ? "bg-amber-500"
      : tone === "ok"
        ? "bg-emerald-500"
        : "bg-muted-foreground/60";

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border/50 bg-background/30 px-4 py-3 transition-colors hover:bg-background/60">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {stats.subName || "Unnamed subject"}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {stats.marked}/{stats.totalPeriods} periods · {bunksLabel}
          </p>
        </div>
        <StatusPill
          label={pctText}
          tone={tone}
          // Mono is already part of StatusPill — no extra wrapper needed.
          // Just hand it the formatted percentage.
          className="font-mono"
        />
      </div>

      {/* Mini progress bar. h-1 keeps it whisper-quiet — the pill is the loud
          signal; this is the supporting visual. */}
      <div
        className="h-1 w-full overflow-hidden rounded-full bg-muted/60"
        role="progressbar"
        aria-valuenow={Math.round(barPct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${stats.subName} attendance ${pctText}`}
      >
        <div
          className={cn("h-full rounded-full transition-[width]", barFillClass)}
          style={{ width: `${barPct}%` }}
        />
      </div>
    </li>
  );
}

export function AttendanceStats() {
  const [state, setState] = React.useState<FetchState>({ kind: "loading" });

  // Track the current in-flight request so a quick remount/refetch doesn't
  // race a stale response onto the screen. Plain abort-controller pattern.
  React.useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/attendance-stats", {
          // The proxy + Lambda already handle Cache-Control. We pass
          // no-store so the browser doesn't bypass our auth-bound proxy with
          // a stale RSC cache when the user signs out + back in as someone
          // else inside the same window.
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`request failed: ${res.status}`);
        }
        const data = (await res.json()) as AttendanceStatsResponse;
        if (cancelled) return;
        setState({ kind: "ok", data });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({
          kind: "error",
          message: err instanceof Error ? err.message : "unknown error",
        });
      }
    }

    void load();

    // Re-fetch when the tab regains focus — common case is "student marked
    // attendance, switched tabs to show a friend, comes back". 5-min
    // Cache-Control on the proxy keeps this cheap.
    const onFocus = () => {
      // Fire a fresh fetch; the abort-on-unmount above ensures the previous
      // in-flight one is canceled before a new mount starts.
      void load();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      controller.abort();
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (state.kind === "loading") {
    return (
      <ul className="space-y-2.5">
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </ul>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3">
        <p className="text-sm text-foreground">
          Couldn&apos;t load your stats just now.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Try refreshing the page in a moment — the backend may be
          cold-starting.
        </p>
      </div>
    );
  }

  const stats = state.data.stats ?? [];
  const targetPct = state.data.targetPct ?? 0.75;

  if (stats.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border/60 bg-background/30 px-4 py-6 text-center">
        <p className="text-sm text-foreground">No class data yet.</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Once your first scanned period gets marked, your subject-by-subject
          breakdown shows up here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2.5">
        {stats.map((subject) => (
          <SubjectRow
            key={subject.subId}
            stats={subject}
            targetPct={targetPct}
          />
        ))}
      </ul>

      {/* Quiet footer — clarifies what target the bunks-left count is held
          against. Mono caption matches the SectionCard eyebrow rhythm. */}
      <p className="font-mono text-[10px] tracking-wider text-muted-foreground/80 uppercase">
        Bunks-left math holds you at {Math.round(targetPct * 100)}% or above.
      </p>
    </div>
  );
}

export default AttendanceStats;
