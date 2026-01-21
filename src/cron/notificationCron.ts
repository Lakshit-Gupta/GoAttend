import { handleSendNotifications } from "@/lib/handleSendNotifications";
import cron from "node-cron";

const isDev = process.env.NODE_ENV === "development";

export const startNotificationCron = () => {
  if (isDev) {
    console.log("⏭️ Skipping notification cron in development mode");
    return;
  }
  
  console.log("🕐 Starting notification cron job");

  // Run every 3 seconds
  cron.schedule("*/3 * * * * *", async () => {
    await handleSendNotifications();
  });
};

// Auto-start the cron job when this module is imported
console.log("📦 Notification cron module loaded");
startNotificationCron();
