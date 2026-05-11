"use client";

/**
 * Extension-based pairing UI.
 *
 * The bookmarklet path (PairCAMUBookmarklet.tsx) is empirically unreliable
 * on the CAMU portal — their anti-debug script hooks `window.location`,
 * `window.open`, and `navigator.clipboard.writeText`, so token transport
 * fails silently. The Chrome MV3 extension bypasses every one of these
 * hooks because:
 *
 *   - chrome.scripting runs in extension privilege, not page JS context —
 *     CAMU's hooks can't intercept it
 *   - chrome.tabs.create initiates the navigation from the extension, so
 *     the URL fragment (#rt=...) cannot be stripped by the page
 *
 * Distribution path is unpacked install (Developer Mode → Load unpacked)
 * because Chrome Web Store review + the $5 dev fee are unjustified for a
 * single-college audience. We host the extension files at
 * `/extension/*` plus a downloadable zip at `/attend-pair-extension.zip`.
 *
 * Steps shown in the card mirror the standard "load unpacked" flow.
 */

import { Button } from "@/components/ui/button";
import { DownloadIcon, ExternalLink } from "lucide-react";

export default function PairCAMUExtension() {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">
          Recommended: install the pair extension
        </h3>
        <p className="text-xs text-muted-foreground">
          The bookmarklet path is fragile — your portal&rsquo;s anti-debug
          script blocks redirects and clipboard writes. The extension bypasses
          all of that. One-time install, takes ~30 seconds.
        </p>
      </div>

      <ol className="space-y-4 text-sm">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            01
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">Download the extension.</p>
            <Button asChild variant="outline" size="sm">
              <a href="/attend-pair-extension.zip" download>
                <DownloadIcon className="h-3 w-3" aria-hidden />
                Download zip (5 KB)
              </a>
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Unzip it anywhere on your computer. You&rsquo;ll point Chrome at
              the unzipped folder in the next step.
            </p>
          </div>
        </li>

        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            02
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">Load it as an unpacked extension.</p>
            <Button asChild variant="outline" size="sm">
              <a href="chrome://extensions" target="_blank" rel="noreferrer">
                <ExternalLink className="h-3 w-3" aria-hidden />
                chrome://extensions
              </a>
            </Button>
            <p className="text-[11px] text-muted-foreground">
              On that page: turn on{" "}
              <span className="font-mono">Developer mode</span> (top right) →
              click <span className="font-mono">Load unpacked</span> → pick the{" "}
              <span className="font-mono">attend-pair-extension</span> folder
              you unzipped.
            </p>
            <p className="text-[11px] text-muted-foreground">
              On Edge: <span className="font-mono">edge://extensions</span>.
              On Brave: <span className="font-mono">brave://extensions</span>.
              Firefox uses a different format and isn&rsquo;t supported in
              this build.
            </p>
          </div>
        </li>

        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            03
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">
              Open the portal, click the extension, click{" "}
              <span className="font-medium">Pair this tab</span>.
            </p>
            <a
              href="https://student.bennetterp.camu.in/v2"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Open portal
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
            <p className="text-[11px] text-muted-foreground">
              The extension reads your portal session and opens the pair page
              automatically. No copy-paste, no popups blocked, no token in the
              URL bar.
            </p>
          </div>
        </li>
      </ol>
    </div>
  );
}
