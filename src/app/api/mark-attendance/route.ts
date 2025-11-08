import { prisma } from "@/lib/prisma";
import { markAttendanceForUser } from "@/lib/markAttendanceForUser";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { qrCache } from "@/lib/qrCache"; // Import the cache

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

    const results = await Promise.all(
      users.map((user) => markAttendanceForUser(user, qrValue))
    );

    const successfulUsers = users.filter(
      (user, index) => results[index] === true
    );

    // Insert notifications for successful users
    if (successfulUsers.length > 0) {
      await prisma.notification.createMany({
        data: successfulUsers.map((user) => ({
          userId: user.id,
          timestamp: new Date(),
        })),
      });
    }

    return NextResponse.json(
      {
        success: true,
        message: `Attendance marked for ${successfulUsers.length} users.`,
        // message: "Attendance marked successfully",
        markedAttendanceCount: successfulUsers.length,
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
