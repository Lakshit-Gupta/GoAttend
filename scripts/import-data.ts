// Import data to new database
import { PrismaClient } from "../src/generated/prisma";
import * as fs from "fs";

const prisma = new PrismaClient();

interface ExportedData {
  exportedAt: string;
  users: Array<{
    id: string;
    clerkId: string;
    email: string;
    password: string;
    userData: unknown;
    inUse: boolean;
    stuID: string;
    cookie: string | null;
    whatsappNumber: string | null;
    isAdmin: boolean;
    getNotification: boolean;
    allowed: boolean;
    userObject: unknown;
    emailNotification: boolean;
    whatsappNotification: boolean;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    userId: string;
    timestamp: string;
    send: boolean;
  }>;
  attendanceLogs: Array<{
    id: string;
    batchId: string;
    userId: string;
    userName: string;
    stuID: string;
    status: string;
    error: string | null;
    createdAt: string;
  }>;
}

async function importData() {
  console.log("📥 Importing data to new database...\n");

  const filename = "db-export.json";
  
  if (!fs.existsSync(filename)) {
    console.error(`❌ ${filename} not found. Run export-data.ts first.`);
    process.exit(1);
  }

  const data: ExportedData = JSON.parse(fs.readFileSync(filename, "utf-8"));
  console.log(`📄 Export from: ${data.exportedAt}`);
  console.log(`   Users: ${data.users.length}`);
  console.log(`   Notifications: ${data.notifications.length}`);
  console.log(`   Attendance Logs: ${data.attendanceLogs.length}\n`);

  try {
    // Test connection first
    console.log("🔌 Testing new database connection...");
    await prisma.$queryRaw`SELECT 1`;
    console.log("✅ Connected to new database!\n");

    // Import users
    console.log("👥 Importing users...");
    for (const user of data.users) {
      try {
        await prisma.user.create({
          data: {
            id: user.id,
            clerkId: user.clerkId,
            email: user.email,
            password: user.password,
            userData: user.userData as object,
            inUse: user.inUse,
            stuID: user.stuID,
            cookie: user.cookie,
            whatsappNumber: user.whatsappNumber,
            isAdmin: user.isAdmin,
            getNotification: user.getNotification,
            allowed: user.allowed,
            userObject: user.userObject as object,
            emailNotification: user.emailNotification,
            whatsappNotification: user.whatsappNotification,
            createdAt: new Date(user.createdAt),
          },
        });
        console.log(`   ✅ ${user.email}`);
      } catch (error) {
        console.log(`   ⚠️ ${user.email} - ${error instanceof Error ? error.message : "error"}`);
      }
    }

    // Import notifications (skip old ones, just import structure)
    console.log("\n📬 Importing notifications...");
    let notifCount = 0;
    for (const notif of data.notifications) {
      try {
        await prisma.notification.create({
          data: {
            id: notif.id,
            userId: notif.userId,
            timestamp: new Date(notif.timestamp),
            send: notif.send,
          },
        });
        notifCount++;
      } catch {
        // Skip duplicates or errors
      }
    }
    console.log(`   ✅ Imported ${notifCount} notifications`);

    // Import attendance logs
    if (data.attendanceLogs.length > 0) {
      console.log("\n📋 Importing attendance logs...");
      let logCount = 0;
      for (const log of data.attendanceLogs) {
        try {
          await prisma.attendanceLog.create({
            data: {
              id: log.id,
              batchId: log.batchId,
              userId: log.userId,
              userName: log.userName,
              stuID: log.stuID,
              status: log.status,
              error: log.error,
              createdAt: new Date(log.createdAt),
            },
          });
          logCount++;
        } catch {
          // Skip duplicates or errors
        }
      }
      console.log(`   ✅ Imported ${logCount} attendance logs`);
    }

    console.log("\n🎉 Import complete!");
    console.log("\nNext steps:");
    console.log("1. Update Vercel environment variables with new DATABASE_URL");
    console.log("2. Redeploy to Vercel");
    console.log("3. Test the warmup button - should be much faster now!");

  } catch (error) {
    console.error("❌ Import failed:", error);
  } finally {
    await prisma.$disconnect();
  }
}

importData();
