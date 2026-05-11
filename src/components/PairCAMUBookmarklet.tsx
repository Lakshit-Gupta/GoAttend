"use client";

/**
 * Bookmarklet pairing UI.
 *
 * The bookmarklet is the only viable pairing path on Bennett's tenant
 * because both CAMU client_ids (`78e150dc-...` SPA, `4da17239-...` mobile)
 * have "Allow public client flows" disabled at the AAD app registration
 * level — so Device Code Flow returns AADSTS7000218 and ROPC returns
 * AADSTS5000224. Empirically confirmed 2026-05-08.
 *
 * Flow:
 *   1. User signs in to `student.bennetterp.camu.in/v2` normally
 *      (CAMU's server-side flow uses its own client_secret, so headless
 *      auth is disabled but human sign-in is fine).
 *   2. After landing on the CAMU dashboard, user clicks the pairing
 *      bookmark in their bookmarks bar.
 *   3. The bookmarklet JS reads the MSAL refresh token from CAMU's
 *      `localStorage` and redirects to our `/pair-callback#rt=<token>`.
 *   4. Our pair-callback page POSTs to `/api/camu-pair` (same-origin —
 *      Clerk session attaches), the existing pair endpoint validates +
 *      stores, and the user lands on the dashboard authenticated.
 *
 * Security notes:
 *   - The refresh token is in the URL fragment for one page load only;
 *     `pair-callback` scrubs the hash via `history.replaceState` before
 *     posting. Fragments never reach the server.
 *   - The bookmarklet's origin URL is baked from `window.location.origin`
 *     at render time, so dragging it from `localhost:3000` produces a
 *     localhost-targeting bookmark, and dragging from production produces
 *     a prod-targeting bookmark.
 *   - Anti-debug on CAMU blocks F12/devtools but does not block
 *     bookmarklet execution (bookmarklets run via `javascript:` URI scheme,
 *     not through the devtools console).
 */

import { useEffect, useRef } from "react";
import { BookmarkIcon, ExternalLink } from "lucide-react";

/**
 * Build the bookmarklet `javascript:` URI for the given app origin.
 *
 * The inner JS scans `localStorage` (and `sessionStorage` as a fallback)
 * for an MSAL entry whose key contains `refreshtoken` (case-insensitive)
 * and whose JSON value has a `secret` field. That `secret` is the raw
 * Microsoft refresh token. We URL-encode it and redirect.
 *
 * Defensive checks (so the bookmarklet doesn't blow up on the CAMU page):
 *   - try/catch around JSON.parse for non-JSON entries
 *   - require `secret.length > 100` to skip unrelated short strings
 *   - fallback alert if no token found, with a hint about signing in first
 */
function buildBookmarklet(origin: string): string {
  // The function body — kept compact so it fits comfortably in a bookmark
  // (~1 KB). NOT minified by a tool to keep this readable in source; the
  // browser will minify-execute it just fine.
  //
  // Strategy: BULLETPROOF prompt-based extraction.
  //
  // Why not redirect / window.open / clipboard?
  // CAMU's anti-debug script aggressively hooks:
  //   - window.location setter (strips URL fragment before navigation)
  //   - window.open       (silently no-ops, returns truthy fake window)
  //   - navigator.clipboard.writeText (silently rejects)
  // Empirically confirmed 2026-05-11 — every redirect/copy attempt either
  // dropped the token or did nothing visible.
  //
  // What works: window.prompt(). It's a built-in browser dialog that CAMU's
  // script can't redirect or strip. The user sees the raw token in a
  // pre-selected text field, presses Ctrl+C to copy, then pastes into the
  // textarea on /pair-callback. Slow (4 clicks instead of 1) but RELIABLE.
  const js = `(function(){
try{
  var stores=[localStorage,sessionStorage];
  var found=null;
  for(var s=0;s<stores.length;s++){
    var st=stores[s];
    for(var i=0;i<st.length;i++){
      var k=st.key(i);
      if(!k||k.toLowerCase().indexOf('refreshtoken')<0)continue;
      var raw=st.getItem(k);
      if(!raw)continue;
      try{
        var v=JSON.parse(raw);
        if(v&&typeof v.secret==='string'&&v.secret.length>100){
          found=v.secret;
          break;
        }
      }catch(e){}
    }
    if(found)break;
  }
  if(!found){
    alert('No portal refresh token found.\\nSign in to your college portal first, then click the bookmarklet again.');
    return;
  }
  // Best-effort clipboard write (silently fails on hooked pages).
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(found);
    }
  }catch(e){}
  // The reliable path: prompt() shows token in a selectable textbox.
  // The text is pre-selected — user just hits Ctrl+C then OK.
  prompt('Token ready. Press Ctrl+C to copy, then OK.\\nThen go to ${origin}/pair-callback and paste into the textarea.',found);
}catch(e){
  alert('Pairing bookmarklet failed: '+e.message);
}
})();`;
  // Compress whitespace and wrap as `javascript:` URI.
  const compact = js.replace(/\s*\n\s*/g, "");
  return "javascript:" + encodeURI(compact);
}

export default function PairCAMUBookmarklet() {
  // React 18+ blocks `javascript:` URLs assigned to `href` via JSX —
  // throws "React has blocked a javascript: URL as a security precaution"
  // even though that's exactly what bookmarklets need. We work around it
  // by setting the attribute via the DOM ref after mount; React doesn't
  // sanitize attributes set this way.
  const anchorRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (anchorRef.current) {
      anchorRef.current.setAttribute(
        "href",
        buildBookmarklet(window.location.origin),
      );
    }
  }, []);

  return (
    <div className="space-y-4">
      <ol className="space-y-4 text-sm">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            01
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">
              Drag this button to your browser&rsquo;s bookmarks bar.
            </p>
            <div>
              {/* The anchor IS the bookmarklet — dragging it to the bookmarks
                  bar saves it as a bookmark with the `javascript:` URI as
                  its target. */}
              <a
                ref={anchorRef}
                draggable
                onClick={(e) => e.preventDefault()}
                className="inline-flex items-center gap-2 rounded-md border border-foreground/30 bg-foreground/5 px-3 py-1.5 text-xs font-medium text-foreground transition-colors cursor-grab hover:bg-foreground/10 active:cursor-grabbing"
              >
                <BookmarkIcon className="h-3 w-3" aria-hidden />
                Pair portal — drag me
              </a>
            </div>
            <p className="font-mono text-[11px] text-muted-foreground">
              Bookmarks bar hidden? Press{" "}
              <kbd className="rounded border border-border/60 bg-background px-1 text-[10px]">
                Ctrl
              </kbd>{" "}
              +{" "}
              <kbd className="rounded border border-border/60 bg-background px-1 text-[10px]">
                Shift
              </kbd>{" "}
              +{" "}
              <kbd className="rounded border border-border/60 bg-background px-1 text-[10px]">
                B
              </kbd>{" "}
              first.
            </p>
          </div>
        </li>

        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            02
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">
              Sign in to your college portal in a new tab.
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
          </div>
        </li>

        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/40 font-mono text-[10px] text-muted-foreground">
            03
          </span>
          <div className="flex-1 space-y-2">
            <p className="text-foreground">
              On the portal dashboard, click the{" "}
              <span className="font-medium">Pair portal</span> bookmark. A
              dialog appears with your pairing token.
            </p>
            <p className="text-xs text-muted-foreground">
              Press <kbd className="rounded border border-border/60 bg-background px-1 text-[10px]">Ctrl</kbd>+<kbd className="rounded border border-border/60 bg-background px-1 text-[10px]">C</kbd>{" "}
              to copy → click OK → come back here and paste into the textarea
              that appears.
            </p>
          </div>
        </li>
      </ol>
    </div>
  );
}
