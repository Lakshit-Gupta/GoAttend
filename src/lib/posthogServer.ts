import "server-only";
import { getPostHog } from "@posthog/next";
import type { IPostHog, PostHogOptions } from "posthog-node";

/**
 * Phase 8b — server-side PostHog client helper.
 *
 * Thin wrapper around `@posthog/next`'s `getPostHog`. The returned client is
 * request-scoped: it reads the PostHog cookie set by the browser SDK so
 * `capture()` / `getAllFlags()` automatically use the current user's
 * distinct_id without us having to plumb it through.
 *
 * Use cases:
 *  - Route handlers that capture server-side events (e.g. once
 *    `/api/camu-pair` succeeds — that endpoint is being built in Phase 3
 *    in another worktree, so we don't touch it here).
 *  - Server components that need to read flag values.
 *
 * Calling this opts the route into dynamic rendering (it touches `cookies()`
 * internally), which is fine for API routes but worth knowing for pages.
 *
 * Returns `null` when `NEXT_PUBLIC_POSTHOG_KEY` is unset so callers can
 * safely no-op in local dev / preview without a key configured.
 */
export async function getServerPostHog(
  options?: Partial<PostHogOptions>
): Promise<IPostHog | null> {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!apiKey) return null;

  return getPostHog(apiKey, {
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    ...options,
  });
}
