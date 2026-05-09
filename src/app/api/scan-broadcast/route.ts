import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Vercel proxy for the class-aware QR broadcast endpoint (Batch L).
 *
 * Forwards to Lambda's `/api/scan-broadcast` which:
 *   - extracts the period_id from the QR (first 24 hex chars),
 *   - looks up enrolled users in the UserPeriod table,
 *   - verifies the scanner is among them,
 *   - fans out CAMU mark-attendance for everyone in parallel
 *     within the ~5s QR TTL window.
 *
 * Frontend `QrScanButton` calls this first; on 404 (no_enrolled_users_for_period)
 * or 403 (scanner_not_enrolled) or 400 (invalid_qr) it falls back to
 * `/api/mark-attendance` (single-user). On 200 the response shape mirrors
 * `mark-attendance`'s batch summary so the existing polling reuses cleanly.
 */
export async function POST(request: Request) {
  const startTotal = Date.now();
  const timings: Record<string, number> = {};
  try {
    const authStart = Date.now();
    const { userId: clerkId, getToken } = await auth();
    timings.auth = Date.now() - authStart;

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tokenStart = Date.now();
    const token = await getToken();
    timings.getToken = Date.now() - tokenStart;

    if (!token) {
      return NextResponse.json(
        { error: "Authentication failed" },
        { status: 401 },
      );
    }

    const body = await request.json();

    const lambdaStart = Date.now();
    const response = await fetch(`${BACKEND_API_URL}/api/scan-broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    timings.lambdaCall = Date.now() - lambdaStart;

    const data = await response.json();
    timings.total = Date.now() - startTotal;

    return NextResponse.json(
      { ...data, _timings: timings },
      { status: response.status },
    );
  } catch (error) {
    timings.total = Date.now() - startTotal;
    console.error(
      `[scan-broadcast] proxy error after ${timings.total}ms:`,
      error,
    );
    return NextResponse.json(
      {
        error: "Failed to communicate with backend",
        details:
          error instanceof Error ? error.message : "Unknown error",
        _timings: timings,
      },
      { status: 502 },
    );
  }
}
