"use client";

/**
 * Bookmarklet pairing callback.
 *
 * The bookmarklet (rendered by `PairCAMUBookmarklet.tsx`) runs on
 * `student.bennetterp.camu.in/v2`, extracts the MSAL refresh token from
 * `localStorage`, and redirects here with the token in the URL fragment:
 *   /pair-callback#rt=<refresh_token>
 *
 * Why fragment, not query string: fragments never reach the server, never
 * appear in nginx/Vercel access logs, never go to the Next.js router. They
 * are pure client-side. We read the fragment, immediately scrub it from
 * the URL bar via `history.replaceState`, then POST the token to
 * `/api/camu-pair` (same-origin, so Clerk session cookie attaches and
 * authentication works).
 *
 * This is the only viable pair flow in environments where the AAD app
 * registration has "Allow public client flows" disabled (Bennett's case
 * — empirically confirmed 2026-05-08 against both `78e150dc-...` SPA
 * client and `4da17239-...` mobile client; both return AADSTS7000218 on
 * device-code grant exchange).
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader, CheckCircle2, XCircle } from "lucide-react";

export const dynamic = "force-dynamic";

type Status = "reading" | "validating" | "success" | "error" | "no-token";

export default function PairCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("reading");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [identity, setIdentity] = useState<{
    email?: string;
    stuID?: string;
    wasReturning?: boolean;
  }>({});
  const [pasteValue, setPasteValue] = useState<string>("");

  // Submit a refresh token (regardless of whether it came from the URL
  // fragment or the manual-paste textarea). Extracted so the no-token
  // fallback path can reuse the same exchange flow.
  const submitToken = useCallback((rt: string) => {
    setStatus("validating");
    fetch("/api/camu-pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    })
      .then(async (resp) => {
        const data = (await resp.json().catch(() => ({}))) as {
          success?: boolean;
          email?: string;
          stuID?: string;
          wasReturning?: boolean;
          error?: string;
        };
        if (!resp.ok || !data.success) {
          setErrorMsg(data.error ?? `Pairing failed (${resp.status}).`);
          setStatus("error");
          return;
        }
        setIdentity({
          email: data.email,
          stuID: data.stuID,
          wasReturning: data.wasReturning ?? false,
        });
        setStatus("success");
      })
      .catch((err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : "Network error.");
        setStatus("error");
      });
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash.length < 2) {
      setStatus("no-token");
      return;
    }

    const params = new URLSearchParams(hash.slice(1));
    const rt = params.get("rt");
    if (!rt) {
      setStatus("no-token");
      return;
    }

    // Scrub the hash from the URL bar BEFORE any await — keeps refresh
    // token out of browser history beyond this single page-load.
    history.replaceState(null, "", window.location.pathname);

    submitToken(rt);
  }, [submitToken]);

  const handlePasteSubmit = useCallback(() => {
    const trimmed = pasteValue.trim();
    if (trimmed.length < 100) {
      setErrorMsg("That doesn't look like a valid refresh token (too short).");
      setStatus("error");
      return;
    }
    submitToken(trimmed);
  }, [pasteValue, submitToken]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {status === "validating" || status === "reading" ? (
              <Loader className="w-4 h-4 animate-spin" />
            ) : status === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-green-600" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600" />
            )}
            {status === "reading" && "Reading pairing token"}
            {status === "validating" && "Validating connection"}
            {status === "success" &&
              (identity.wasReturning
                ? "Connection refreshed"
                : "Account connected")}
            {status === "error" && "Pairing failed"}
            {status === "no-token" && "No pairing token found"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {status === "validating" && (
            <p className="text-muted-foreground">
              Exchanging the pairing token with Microsoft and your portal. This
              usually takes about 1 second.
            </p>
          )}

          {status === "success" && (
            <>
              <p>
                {identity.wasReturning ? "Refreshed for " : "Signed in as "}
                <span className="font-medium">{identity.email}</span>
                {identity.stuID && ` (${identity.stuID})`}.
              </p>
              {identity.wasReturning && (
                <p className="text-xs text-muted-foreground">
                  Your existing connection was already valid — we rotated the
                  underlying tokens to keep it fresh. No action needed.
                </p>
              )}
              <Button
                onClick={() => router.replace("/dashboard")}
                className="w-full"
              >
                Continue to dashboard
              </Button>
            </>
          )}

          {status === "error" && (
            <>
              <p className="text-red-600">{errorMsg}</p>
              <p className="text-xs text-muted-foreground">
                If this keeps happening, sign in to your college portal again
                before clicking the bookmarklet.
              </p>
              <Button
                variant="outline"
                onClick={() => router.replace("/dashboard")}
                className="w-full"
              >
                Back to dashboard
              </Button>
            </>
          )}

          {status === "no-token" && (
            <>
              <p className="text-muted-foreground">
                This page expects a refresh token in the URL fragment from the
                pairing bookmarklet. The bookmarklet may have been blocked by
                the portal&rsquo;s anti-debug script.
              </p>
              <p className="text-xs text-muted-foreground">
                Fallback: the bookmarklet copies the token to your clipboard.
                Paste it below and click Pair.
              </p>
              <textarea
                value={pasteValue}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setPasteValue(e.target.value)
                }
                placeholder="Paste the refresh token here…"
                rows={4}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-[11px] shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
              <div className="flex gap-2">
                <Button
                  onClick={handlePasteSubmit}
                  disabled={pasteValue.trim().length < 100}
                  className="flex-1"
                >
                  Pair with pasted token
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.replace("/dashboard")}
                >
                  Cancel
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
