import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Vercel proxy for the admin-only cafeteria QR generation endpoint.
 *
 * Forwards to Lambda's `POST /api/admin/cafeteria/qr` which:
 *   - validates the caller is signed in AND `isAdmin === true` (403 otherwise),
 *   - looks up the target paired user by cuid,
 *   - calls CAMU `get-student-menu-list` to resolve the meal record for that day,
 *   - calls CAMU `generate-meal-qr-code` with the chosen floor's `facId`,
 *   - returns `{ qrCdId, mealName, facName, srvDte }`.
 *
 * Defense-in-depth: Vercel layer also requires a Clerk session. The actual
 * admin gate lives at the Lambda. Status + body are passed through verbatim
 * so the client can render upstream error messages directly.
 */
export async function POST(request: Request) {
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

    const body = await request.json();

    const response = await fetch(`${BACKEND_API_URL}/api/admin/cafeteria/qr`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("[admin-cafeteria-qr] proxy error:", error);
    return NextResponse.json(
      {
        error: "Failed to communicate with backend",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
