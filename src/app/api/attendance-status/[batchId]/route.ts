import { prisma } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { batchId } = await params;

  if (!batchId) {
    return NextResponse.json(
      { error: "Missing batch ID" },
      { status: 400 }
    );
  }

  try {
    const logs = await prisma.attendanceLog.findMany({
      where: { batchId },
      orderBy: { createdAt: "asc" },
    });

    if (logs.length === 0) {
      return NextResponse.json(
        { error: "Batch not found" },
        { status: 404 }
      );
    }

    // Calculate summary
    const summary = {
      total: logs.length,
      pending: logs.filter((l) => l.status === "pending").length,
      success: logs.filter((l) => l.status === "success").length,
      failed: logs.filter((l) => l.status === "failed").length,
      alreadyMarked: logs.filter((l) => l.status === "already_marked").length,
    };

    // Determine if processing is complete
    const isComplete = summary.pending === 0;

    return NextResponse.json({
      batchId,
      isComplete,
      summary,
      logs: logs.map((log) => ({
        id: log.id,
        userName: log.userName,
        stuID: log.stuID,
        status: log.status,
        error: log.error,
      })),
    });
  } catch (error) {
    console.error("Error fetching attendance status:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
