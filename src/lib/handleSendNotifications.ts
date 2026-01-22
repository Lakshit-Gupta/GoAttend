import { prisma } from "@/lib/prisma";

// Simple lock for cron job - prevents overlapping executions
let isProcessing = false;

export const handleSendNotifications = async () => {
  // If already processing, skip this execution
  if (isProcessing) {
    console.log("⏭️ Skipping execution - previous job still running");
    return;
  }

  // Set lock
  isProcessing = true;

  console.log("🔔 Starting notification processing...");
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        send: false,
      },
    });

    for (const notification of notifications) {
      try {
        const { userId } = notification;
        if (!userId) {
          console.error("Invalid job data:", notification);
          continue;
        }

        console.log("📨 Processing notification:", notification);

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
          console.log("User Not Found");
          continue;
        }

        console.log("Notification processed for user:", user.email);

        // Mark notification as sent
        await prisma.notification.update({
          where: { id: notification.id },
          data: { send: true },
        });
      } catch (error) {
        console.error("Error processing notification:", error);
      }
    }
  } catch (error) {
    console.error("Error sending notifications:", error);
  } finally {
    // Always release the lock
    isProcessing = false;
  }
};
