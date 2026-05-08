import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";

// Phase 8b — small endpoint that returns the Prisma flags (`isAdmin`,
// `allowed`) for the currently signed-in Clerk user. Consumed by
// `PostHogIdentify.tsx` so the client can pass these as identify
// properties (they're not on the Clerk user object).
export async function GET() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { clerkId },
    select: { isAdmin: true, allowed: true },
  });

  if (!user) {
    // User authenticated with Clerk but no Prisma row yet (pre-onboarding).
    return NextResponse.json({ isAdmin: false, allowed: false });
  }

  return NextResponse.json({ isAdmin: user.isAdmin, allowed: user.allowed });
}
