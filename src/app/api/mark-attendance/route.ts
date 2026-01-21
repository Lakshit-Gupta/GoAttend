import { prisma } from "@/lib/prisma";
import { markAttendanceForUser } from "@/lib/markAttendanceForUser";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { qrCache } from "@/lib/qrCache"; // Import the cache
import { waitUntil } from "@vercel/functions";
import { User } from "@/generated/prisma";

// Generate a unique batch ID
function generateBatchId(): string {
  return `batch_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// Background processing function
async function processAttendanceInBackground(
  batchId: string,
  qrValue: string,
  users: User[]
) {
  const successfulUserIds: string[] = [];

  // Process each user and update their status
  await Promise.all(
    users.map(async (user) => {
      try {
        const result = await markAttendanceForUser(user, qrValue);
        
        let status: string;
        let error: string | null = null;
        
        if (result === true) {
          status = "success";
          successfulUserIds.push(user.id);
        } else if (result === "already_marked") {
          status = "already_marked";
        } else {
          status = "failed";
          error = "Attendance marking failed";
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
    })
  );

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

    if (qrCache.isProcessed(qrValue)) {
      console.log("QR code already processed:", qrValue);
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
    qrCache.markAsProcessed(qrValue);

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

    if (!users || users.length === 0) {
      return NextResponse.json(
        { error: "No active users found" },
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
        userName: user.email.split("@")[0], // Use email prefix as name
        stuID: user.stuID,
        status: "pending",
      })),
    });

    // Use waitUntil to process attendance in background
    // This allows us to return immediately while processing continues
    waitUntil(processAttendanceInBackground(batchId, qrValue, users));

    // Return immediately with batchId for status polling
    return NextResponse.json(
      {
        success: true,
        message: `Processing attendance for ${users.length} users...`,
        batchId,
        totalUsers: users.length,
      },
      { status: 200 }
    );
  } catch (error) {
    if (qrValue) {
      qrCache.remove(qrValue);
    }
    console.error("Error marking attendance:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
