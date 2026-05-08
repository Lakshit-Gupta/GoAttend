import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";

// Pin to Node runtime — uses `crypto` module (Edge runtime would silently
// 500 since Edge's webcrypto API has different shape).
export const runtime = "nodejs";
// Never prerender; this reads process.env at request time and the response
// is per-request (admin-gated).
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  Pragma: "no-cache",
} as const;

export async function GET() {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  const user = await prisma.user.findUnique({ where: { clerkId } });
  if (!user?.isAdmin) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  // HMAC with a fixed server-side salt instead of raw SHA-256 — makes the
  // digest non-portable across environments and unusable for offline brute
  // force against weak keys. Salt itself is non-secret (just stops the
  // attacker from precomputing rainbow tables).
  const SALT = "bennett-attendance-env-fingerprint-v1";
  function hmacPrefix(value: string | undefined): string {
    if (!value) return "MISSING";
    return crypto
      .createHmac("sha256", SALT)
      .update(value)
      .digest("hex")
      .slice(0, 16);
  }

  return NextResponse.json(
    {
      INTERNAL_API_KEY_hmac_prefix: hmacPrefix(process.env.INTERNAL_API_KEY),
      ENCRYPTION_KEY_hmac_prefix: hmacPrefix(process.env.ENCRYPTION_KEY),
      MS_CLIENT_ID: process.env.MS_CLIENT_ID,
      MS_TENANT_ID: process.env.MS_TENANT_ID,
    },
    { headers: NO_STORE_HEADERS },
  );
}
