import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { telegramChatId, telegramNotification } = await req.json();

    // Update user's Telegram settings
    const user = await prisma.user.update({
      where: { clerkId: userId },
      data: {
        telegramChatId: telegramChatId || null,
        telegramNotification: telegramNotification || false,
      },
    });

    return NextResponse.json({
      success: true,
      user: {
        telegramChatId: user.telegramChatId,
        telegramNotification: user.telegramNotification,
      },
    });
  } catch (error) {
    console.error("Error updating Telegram settings:", error);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: {
        telegramChatId: true,
        telegramNotification: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error("Error fetching Telegram settings:", error);
    return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    );
  }
}
