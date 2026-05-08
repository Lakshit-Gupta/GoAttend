/**
 * Phase 7b — lazy CAMU cookie refresh helper.
 *
 * When a Next.js server-side path that uses `User.cookie` (currently only
 * `handleSendNotifications.ts`) hits a 401 from CAMU, the stored cookie has
 * expired. Rather than duplicating the OAuth/Microsoft refresh dance in
 * TypeScript, we delegate to the Go backend's internal endpoint which already
 * owns the canonical `RefreshCAMUSession` implementation (see
 * MIGRATION_PLAN.md §Phase 2 + §Phase 7).
 *
 * Runtime contract (depended on, NOT enforced here):
 *   POST {NEXT_PUBLIC_API_URL}/api/internal/refresh-cookie
 *     headers:
 *       X-Internal-Key: <INTERNAL_API_KEY>
 *       Content-Type: application/json
 *     body: { "userId": "<prisma User.id>" }
 *
 *   Responses:
 *     200 {"cookie": "<new connect.sid string>", ...}
 *         → caller stores it on the User row and retries the original request.
 *     401 (e.g. invalid_grant — refresh token rotation broke or user revoked)
 *         → caller should give up; user must re-pair via the OAuth UI.
 *     5xx / network failure
 *         → transient; caller should give up for this notification cycle and
 *           let the cron pick it up next tick.
 *
 * Phase 7a (in a parallel worktree) implements the Go side of this contract;
 * the endpoint may not exist on `master` yet. This helper deliberately fails
 * soft (returns null) so notifications skip rather than throw if the backend
 * is missing.
 */

import "server-only";

export type RefreshOutcome = "succeeded" | "invalid_grant" | "transient_error";

export interface RefreshCookieResult {
  cookie: string | null;
  outcome: RefreshOutcome;
}

interface RefreshCookieResponseBody {
  cookie?: string;
}

/**
 * Calls the Go backend's `/api/internal/refresh-cookie` endpoint.
 *
 * Returns the new cookie string on success, or `null` together with a coarse
 * outcome classification suitable for telemetry.
 *
 * Never throws — every failure path is mapped to (`null`, outcome).
 */
export async function refreshCookieViaInternalEndpoint(
  userId: string,
): Promise<RefreshCookieResult> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL;
  const internalKey = process.env.INTERNAL_API_KEY;

  if (!apiBase || !internalKey) {
    console.error(
      "[refreshCookie] NEXT_PUBLIC_API_URL or INTERNAL_API_KEY env var missing — cannot refresh",
    );
    return { cookie: null, outcome: "transient_error" };
  }

  const url = `${apiBase.replace(/\/$/, "")}/api/internal/refresh-cookie`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify({ userId }),
      // No Next.js fetch cache — every refresh call is a live RPC.
      cache: "no-store",
    });
  } catch (err) {
    console.error(
      `[refreshCookie] network error calling ${url} for user ${userId}:`,
      err,
    );
    return { cookie: null, outcome: "transient_error" };
  }

  if (res.status === 401) {
    // Backend signals invalid_grant — user must re-pair.
    console.warn(
      `[refreshCookie] backend returned 401 for user ${userId} — refresh token invalid`,
    );
    return { cookie: null, outcome: "invalid_grant" };
  }

  if (!res.ok) {
    console.error(
      `[refreshCookie] backend returned ${res.status} for user ${userId}`,
    );
    return { cookie: null, outcome: "transient_error" };
  }

  let body: RefreshCookieResponseBody;
  try {
    body = (await res.json()) as RefreshCookieResponseBody;
  } catch (err) {
    console.error(
      `[refreshCookie] failed to parse JSON response for user ${userId}:`,
      err,
    );
    return { cookie: null, outcome: "transient_error" };
  }

  if (!body.cookie || typeof body.cookie !== "string") {
    console.error(
      `[refreshCookie] backend response missing 'cookie' field for user ${userId}`,
    );
    return { cookie: null, outcome: "transient_error" };
  }

  return { cookie: body.cookie, outcome: "succeeded" };
}
