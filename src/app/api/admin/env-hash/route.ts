import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";

export async function GET() {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({ where: { clerkId } });
  if (!user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  function shaPrefix(value: string | undefined): string {
    if (!value) return "MISSING";
    return crypto.createHash("sha256").update(value).digest("hex").slice(0, 16);
  }

  return NextResponse.json({
    INTERNAL_API_KEY_sha256_prefix: shaPrefix(process.env.INTERNAL_API_KEY),
    ENCRYPTION_KEY_sha256_prefix: shaPrefix(process.env.ENCRYPTION_KEY),
    MS_CLIENT_ID: process.env.MS_CLIENT_ID,
    MS_TENANT_ID: process.env.MS_TENANT_ID,
  });
}
