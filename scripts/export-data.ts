// Export data from current database
import { PrismaClient } from "../src/generated/prisma";
import * as fs from "fs";

const prisma = new PrismaClient();

async function exportData() {
  console.log("📦 Exporting data from current database...\n");

  try {
    // Export users
    const users = await prisma.user.findMany();
    console.log(`✅ Found ${users.length} users`);

    // Export notifications
    const notifications = await prisma.notification.findMany();
    console.log(`✅ Found ${notifications.length} notifications`);

    // Export attendance logs
    const attendanceLogs = await prisma.attendanceLog.findMany();
    console.log(`✅ Found ${attendanceLogs.length} attendance logs`);

    const exportData = {
      exportedAt: new Date().toISOString(),
      users,
      notifications,
      attendanceLogs,
    };

    const filename = "db-export.json";
    fs.writeFileSync(filename, JSON.stringify(exportData, null, 2));
    
    console.log(`\n🎉 Data exported to ${filename}`);
    console.log("\nNext steps:");
    console.log("1. Get your new Neon connection string");
    console.log("2. Update DATABASE_URL in .env with the new connection string");
    console.log("3. Run: npx prisma db push");
    console.log("4. Run: npx tsx scripts/import-data.ts");

  } catch (error) {
    console.error("❌ Export failed:", error);
  } finally {
    await prisma.$disconnect();
  }
}

exportData();
