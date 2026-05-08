"use client";

/**
 * Phase 6 — fallback pairing UI for the case where Device Code Flow is
 * disabled at the IdP (Microsoft returns AADSTS7000218 from the
 * `/devicecode` endpoint).
 *
 * Implementation status: PLACEHOLDER ONLY.
 *
 * The bookmarklet approach (a one-line JS bookmarklet that the user drags
 * to their bookmark bar; clicking it while signed into CAMU posts the
 * MSAL refresh token from `localStorage` to /api/camu-pair) is documented
 * in `MIGRATION_PLAN.md` Phase 6 §"Fallback path: bookmarklet". The
 * actual bookmarklet source is deferred to post-holiday verification —
 * we won't know the exact MSAL localStorage key shape or whether
 * Bennett's tenant uses a different `client_id` until classes resume and
 * we can capture a fresh HAR.
 *
 * For now, this component renders as a small informational card so the
 * UI stays consistent and we have a place to plug the bookmarklet in
 * once it's verified.
 */

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BookmarkIcon } from "lucide-react";

export default function PairCAMUBookmarklet() {
  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BookmarkIcon className="w-4 h-4" />
          Bookmarklet pairing (fallback)
        </CardTitle>
        <CardDescription>
          For when Device Code Flow is unavailable.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          Implementation deferred to post-holiday verification. Once we
          confirm the Microsoft tenant&rsquo;s app registration shape (after
          classes resume, see{" "}
          <code className="text-xs">MIGRATION_PLAN.md</code> Phase 6
          &ldquo;Fallback path: bookmarklet&rdquo;), we&rsquo;ll wire up a
          drag-to-bookmark-bar JS snippet that reads the MSAL refresh
          token from <code className="text-xs">localStorage</code> on{" "}
          <code className="text-xs">student.bennetterp.camu.in/v2</code>{" "}
          and POSTs it to{" "}
          <code className="text-xs">/api/camu-pair</code>.
        </p>
        <p>
          Why we&rsquo;re holding off: we don&rsquo;t yet know the exact
          MSAL <code className="text-xs">localStorage</code> key shape on
          a fresh CAMU sign-in, and Phase 9 of the plan requires a fresh
          HAR capture before this can be implemented safely.
        </p>
      </CardContent>
    </Card>
  );
}
