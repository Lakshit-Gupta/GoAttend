"use client";

import { useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import { usePostHog } from "@posthog/next";

/**
 * Phase 8b — bridges Clerk's signed-in user into PostHog's identity model.
 *
 * Behaviour:
 *  - When Clerk reports a loaded, signed-in user, calls `posthog.identify(clerkId, {...})`.
 *  - Fetches `isAdmin` / `allowed` from `/api/me` (those flags live on the Prisma User row,
 *    not the Clerk user). Falls back gracefully if the call fails.
 *  - When the user signs out, calls `posthog.reset()` exactly once so the next anonymous
 *    session gets a fresh distinct_id.
 *  - Re-runs identification when Clerk's user id changes (account switch).
 *
 * Must be mounted inside `<PostHogProvider>` and inside `<ClerkProvider>`.
 */
export function PostHogIdentify() {
  const { isLoaded, isSignedIn, user } = useUser();
  const posthog = usePostHog();

  // Track the last identified user id so we don't spam identify() on every render.
  const lastIdentifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !posthog) return;

    if (isSignedIn && user) {
      // Avoid re-identifying the same user on every render.
      if (lastIdentifiedRef.current === user.id) return;
      lastIdentifiedRef.current = user.id;

      const baseProps: Record<string, unknown> = {
        email: user.primaryEmailAddress?.emailAddress,
        name: user.fullName,
      };

      // Identify immediately with what Clerk gives us so the event isn't
      // delayed behind our own DB round-trip. Then enrich with Prisma flags
      // once /api/me responds.
      posthog.identify(user.id, baseProps);

      let cancelled = false;
      fetch("/api/me", { credentials: "include" })
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as { isAdmin?: boolean; allowed?: boolean };
        })
        .then((data) => {
          if (cancelled || !data) return;
          posthog.identify(user.id, {
            ...baseProps,
            isAdmin: data.isAdmin ?? false,
            allowed: data.allowed ?? false,
          });
        })
        .catch(() => {
          // Non-fatal — we already identified with the basic props above.
        });

      return () => {
        cancelled = true;
      };
    }

    // Signed out: reset PostHog identity exactly once per logout transition.
    if (!isSignedIn && lastIdentifiedRef.current !== null) {
      lastIdentifiedRef.current = null;
      posthog.reset();
    }
  }, [isLoaded, isSignedIn, user, posthog]);

  return null;
}
