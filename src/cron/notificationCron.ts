import { handleSendNotifications } from "@/lib/handleSendNotifications";
import cron from "node-cron";

export const startNotificationCron = () => {
  console.log("🕐 Starting notification cron job");

  // Run every 3 seconds
  cron.schedule("*/3 * * * * *", async () => {
    await handleSendNotifications();
  });
};

// Auto-start the cron job when this module is imported
console.log("📦 Notification cron module loaded, starting cron job...");
startNotificationCron();
