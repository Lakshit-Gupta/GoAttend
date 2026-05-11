import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/**
 * Vercel proxy for the admin-only PERMANENT cafeteria QR generation endpoint.
 *
 * Forwards to Lambda's `POST /api/admin/cafeteria/permanent-qr` which:
 *   - validates the caller is signed in AND `isAdmin === true` (403 otherwise),
 *   - looks up the target paired user by cuid,
 *   - calls CAMU `generate-permanent-qr-code` with the target's stuId + InId,
 *   - returns `{ qrCdId, stuId, inId }` where `qrCdId` is the comma-joined
 *     `<InId>,<stuId>,PERM_CAF_QRCODE,<24hex>,<64hex>` payload.
 *
 * Unlike the meal QR flow, this endpoint takes only `targetUserId` — the
 * permanent QR is floor/day/meal-agnostic.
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

    const response = await fetch(
      `${BACKEND_API_URL}/api/admin/cafeteria/permanent-qr`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
      },
    );

    const data = await response.json().catch(() => ({}));

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("[admin-cafeteria-permanent-qr] proxy error:", error);
    return NextResponse.json(
      {
        error: "Failed to communicate with backend",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
