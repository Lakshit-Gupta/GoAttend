import { prisma } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET() {
  const startTime = Date.now();
  
  try {
    // Simple query to wake up the database
    const result = await prisma.$queryRaw`SELECT 1 as ping`;
    const duration = Date.now() - startTime;
    
    console.log(`🔥 Database warmed up in ${duration}ms`);
    
    return NextResponse.json({
      success: true,
      message: "Database is warm!",
      duration,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error("❌ Database warmup failed:", error);
    
    return NextResponse.json(
      {
        success: false,
        message: "Failed to connect to database",
        duration,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

// POST endpoint for authenticated admin warmup with more details
export async function POST() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startTime = Date.now();

  try {
    // Check if user is admin
    const user = await prisma.user.findUnique({
      where: { clerkId },
      select: { isAdmin: true, email: true },
    });

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    // Get stats about active users
    const activeUsersCount = await prisma.user.count({
      where: {
        inUse: true,
        allowed: true,
        cookie: { not: null },
      },
    });

    const totalUsers = await prisma.user.count();
    
    const duration = Date.now() - startTime;

    console.log(`🔥 Admin warmup by ${user.email} - ${duration}ms`);

    return NextResponse.json({
      success: true,
      message: "Database is warm and ready!",
      duration,
      stats: {
        totalUsers,
        activeUsers: activeUsersCount,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error("❌ Admin warmup failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to warm up database",
        duration,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
