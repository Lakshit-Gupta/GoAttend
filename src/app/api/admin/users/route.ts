import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Vercel proxy for the admin-only paired-user list. Forwards the caller's
 * Clerk Bearer token to Lambda's `/api/admin/users`, which admin-gates and
 * returns minimal display fields only (id / email / stuID / isAdmin /
 * createdAt) — no secrets in the payload.
 *
 * Used by the admin cafeteria-QR UI to populate the target-user dropdown
 * so operators don't paste a cuid by hand.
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

    const response = await fetch(`${BACKEND_API_URL}/api/admin/users`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (err) {
    console.error("[admin/users] proxy error:", err);
    return NextResponse.json(
      {
        error: "Failed to communicate with backend",
        details: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
