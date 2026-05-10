import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Vercel proxy for the per-user attendance stats endpoint (B1).
 *
 * Lambda computes per-subject attendance % + bunks-left from the join of
 * UserPeriod and AttendanceLog (joined on `userId, periodId`). We forward
 * the Clerk session token so Lambda can identify the caller — no body, no
 * query params; the user ID is implicit in the token.
 *
 * The Lambda handler sets `Cache-Control: private, max-age=300` on its 200
 * response. We pass that through unchanged so the browser memoizes for 5
 * minutes. We deliberately avoid Next's RSC fetch cache (`cache: "no-store"`)
 * because stats are per-user and the dashboard already paints a loading
 * skeleton — caching at the proxy layer would mean signed-in user A could
 * occasionally see signed-in user B's numbers under a load balancer reuse
 * scenario, which is a bigger UX bug than re-fetching every time.
 */
export async function GET() {
  try {
    const { userId: clerkId, getToken } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getToken();
    if (!token) {
      return NextResponse.json(
        { error: "Authentication failed" },
        { status: 401 },
      );
    }

    const response = await fetch(`${BACKEND_API_URL}/api/attendance-stats`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const data = await response.json();

    // Forward the upstream Cache-Control so the browser can dedupe rapid
    // refreshes (e.g. tab focus, dashboard re-mount). 5 minutes matches what
    // Lambda emits and is short enough that re-checking after a successful
    // mark feels live.
    const upstreamCC = response.headers.get("Cache-Control");
    const headers = upstreamCC
      ? { "Cache-Control": upstreamCC }
      : undefined;

    return NextResponse.json(data, {
      status: response.status,
      headers,
    });
  } catch (error) {
    console.error("[attendance-stats] proxy error:", error);
    return NextResponse.json(
      {
        error: "Failed to communicate with backend",
        details:
          error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
