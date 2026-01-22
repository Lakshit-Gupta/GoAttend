import { prisma } from "@/lib/prisma";
import { markAttendanceForUser } from "@/lib/markAttendanceForUser";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { User } from "@/generated/prisma";

// Simple in-memory deduplication (only works within same request, but prevents double-clicks)
const recentQrCodes = new Map<string, number>();
const QR_COOLDOWN_MS = 10000; // 10 seconds cooldown

function isRecentlyProcessed(qrValue: string): boolean {
  const lastTime = recentQrCodes.get(qrValue);
  if (lastTime && Date.now() - lastTime < QR_COOLDOWN_MS) {
    return true;
  }
  return false;
}

function markAsRecent(qrValue: string): void {
  recentQrCodes.set(qrValue, Date.now());
  // Cleanup old entries
  for (const [key, time] of recentQrCodes) {
    if (Date.now() - time > QR_COOLDOWN_MS * 2) {
      recentQrCodes.delete(key);
    }
  }
}

// Generate a unique batch ID
function generateBatchId(): string {
  return `batch_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// Process attendance synchronously for reliability
async function processAttendance(
  batchId: string,
  qrValue: string,
  users: User[]
): Promise<{ successCount: number; failedCount: number; alreadyMarkedCount: number }> {
  const successfulUserIds: string[] = [];
  let failedCount = 0;
  let alreadyMarkedCount = 0;

  // Process users sequentially to avoid overwhelming the API
  for (const user of users) {
    try {
      console.log(`Processing attendance for ${user.stuID}...`);
      const result = await markAttendanceForUser(user, qrValue);
      
      let status: string;
      let error: string | null = null;
      
      if (result === true) {
        status = "success";
        successfulUserIds.push(user.id);
        console.log(`✅ Success for ${user.stuID}`);
      } else if (result === "already_marked") {
        status = "already_marked";
        alreadyMarkedCount++;
        console.log(`⚠️ Already marked for ${user.stuID}`);
      } else {
        status = "failed";
        error = "Attendance marking failed";
        failedCount++;
        console.log(`❌ Failed for ${user.stuID}`);
      }

      // Update the attendance log status
      await prisma.attendanceLog.updateMany({
        where: {
          batchId,
          userId: user.id,
        },
        data: {
          status,
          error,
        },
      });
    } catch (err) {
      failedCount++;
      console.error(`❌ Error for ${user.stuID}:`, err);
      // Update status to failed on error
      await prisma.attendanceLog.updateMany({
        where: {
          batchId,
          userId: user.id,
        },
        data: {
          status: "failed",
          error: err instanceof Error ? err.message : "Unknown error",
        },
      });
    }
  }

  // Create notifications for successful users
  if (successfulUserIds.length > 0) {
    await prisma.notification.createMany({
      data: successfulUserIds.map((userId) => ({
        userId,
        timestamp: new Date(),
      })),
    });
  }

  console.log(
    `Batch ${batchId} completed: ${successfulUserIds.length}/${users.length} successful`
  );

  return {
    successCount: successfulUserIds.length,
    failedCount,
    alreadyMarkedCount,
  };
}

export async function POST(request: Request) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { qrValue } = await request.json();

  try {
    console.log("Received QR value:", qrValue);

    if (!qrValue) {
      return NextResponse.json(
        { error: "Missing QR code value" },
        { status: 400 }
      );
    }

    // Simple deduplication check (works per-instance, prevents rapid double-scans)
    if (isRecentlyProcessed(qrValue)) {
      console.log("QR code recently processed:", qrValue);
      return NextResponse.json(
        {
          success: true,
          message: "Attendance already processed for this QR code",
          alreadyProcessed: true,
        },
        { status: 200 }
      );
    }

    console.log("Processing new QR code:", qrValue);
    markAsRecent(qrValue);

    const users = await prisma.user.findMany({
      where: {
        inUse: true,
        allowed: true,
        stuID: { not: undefined },
        cookie: { not: undefined },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    console.log(`Found ${users.length} active users to process`);

    if (!users || users.length === 0) {
      return NextResponse.json(
        { error: "No active users found. Make sure users have inUse=true, allowed=true, and valid cookies." },
        { status: 404 }
      );
    }

    // Generate a unique batch ID for this scan
    const batchId = generateBatchId();

    // Create pending attendance logs for all users upfront
    await prisma.attendanceLog.createMany({
      data: users.map((user) => ({
        batchId,
        userId: user.id,
        userName: user.email.split("@")[0],
        stuID: user.stuID,
        status: "pending",
      })),
    });

    // Process attendance SYNCHRONOUSLY for reliability
    // This ensures all attendance is marked before returning
    const result = await processAttendance(batchId, qrValue, users);

    return NextResponse.json(
      {
        success: true,
        message: `Attendance processed: ${result.successCount} success, ${result.failedCount} failed, ${result.alreadyMarkedCount} already marked`,
        batchId,
        totalUsers: users.length,
        ...result,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error marking attendance:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
