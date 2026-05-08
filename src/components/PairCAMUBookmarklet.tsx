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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  const js = `(function(){
try{
  var stores=[localStorage,sessionStorage];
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
          window.location='${origin}/pair-callback#rt='+encodeURIComponent(v.secret);
          return;
        }
      }catch(e){}
    }
  }
  alert('No CAMU refresh token found.\\nSign in to student.bennetterp.camu.in first, then click the bookmarklet again.');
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
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BookmarkIcon className="w-4 h-4" />
          Connect Bennett Account
        </CardTitle>
        <CardDescription>
          Two-step pair via CAMU sign-in + a bookmark.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
          <li>
            Drag this button to your bookmarks bar:
            <div className="mt-2 flex justify-center">
              {/* The anchor IS the bookmarklet — dragging it to the bookmarks
                  bar saves it as a bookmark with the `javascript:` URI as
                  its target. */}
              <a
                ref={anchorRef}
                draggable
                onClick={(e) => e.preventDefault()}
                className="inline-flex items-center gap-2 rounded-md border border-primary bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 cursor-grab active:cursor-grabbing"
              >
                <BookmarkIcon className="w-3 h-3" />
                Pair Bennett (drag me)
              </a>
            </div>
            <p className="text-xs italic mt-1">
              Tip: if your browser hides the bookmarks bar, press{" "}
              <kbd className="px-1 border rounded">Ctrl</kbd>+
              <kbd className="px-1 border rounded">Shift</kbd>+
              <kbd className="px-1 border rounded">B</kbd> first.
            </p>
          </li>
          <li>
            Sign in to CAMU normally:
            <div className="mt-1">
              <a
                href="https://student.bennetterp.camu.in/v2"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
              >
                student.bennetterp.camu.in/v2
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </li>
          <li>
            Once you reach the CAMU dashboard, click the{" "}
            <span className="font-medium text-foreground">
              Pair Bennett
            </span>{" "}
            bookmark in your bookmarks bar. We&rsquo;ll auto-redirect back here
            and finish the pair.
          </li>
        </ol>
      </CardContent>
    </Card>
  );
}
