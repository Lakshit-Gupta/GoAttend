import { PrismaClient } from "../src/generated/prisma";
import Database from "better-sqlite3";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";

const prisma = new PrismaClient();
const DB_PATH = "./sqlite-cache.db";

async function syncToSqliteAndUpload() {
  console.log("🔄 Syncing PostgreSQL to SQLite and uploading to S3...\n");

  // Remove old file if exists
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
  }

  // Create SQLite database
  const sqlite = new Database(DB_PATH);

  // Create tables matching Go schema
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      password TEXT,
      name TEXT,
      "inUse" INTEGER DEFAULT 0,
      "stuID" TEXT,
      cookie TEXT,
      "getNotification" INTEGER DEFAULT 0,
      "getNotificationByEmail" INTEGER DEFAULT 0,
      "getNotificationByWA" INTEGER DEFAULT 0,
      "waNumber" TEXT
    );
  `);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      send INTEGER DEFAULT 0
    );
  `);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS attendance_logs (
      id TEXT PRIMARY KEY,
      "batchId" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "userName" TEXT,
      "stuID" TEXT,
      status TEXT NOT NULL,
      error TEXT,
      "timeTaken" INTEGER DEFAULT 0,
      "processedAt" TEXT
    );
  `);

  // Get all users from PostgreSQL
  const users = await prisma.user.findMany();
  console.log(`📥 Found ${users.length} users in PostgreSQL`);

  // Insert users into SQLite
  const insertUser = sqlite.prepare(`
    INSERT OR REPLACE INTO users 
    (id, email, password, name, "inUse", "stuID", cookie, "getNotification", "getNotificationByEmail", "getNotificationByWA", "waNumber")
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let activeCount = 0;
  for (const user of users) {
    const name = user.email.split("@")[0];
    insertUser.run(
      user.id,
      user.email,
      user.password || "",
      name,
      user.inUse ? 1 : 0,
      user.stuID || "",
      user.cookie || "",
      user.getNotification ? 1 : 0,
      user.emailNotification ? 1 : 0,
      user.whatsappNotification ? 1 : 0,
      user.whatsappNumber || ""
    );
    if (user.inUse) {
      console.log(`  ✅ ${user.email} (stuID: ${user.stuID})`);
      activeCount++;
    }
  }
  console.log(`📊 ${activeCount} users have automation enabled\n`);

  // Get notifications
  const notifications = await prisma.notification.findMany();
  console.log(`📥 Found ${notifications.length} notifications`);

  const insertNotification = sqlite.prepare(`
    INSERT OR REPLACE INTO notifications (id, "userId", timestamp, send)
    VALUES (?, ?, ?, ?)
  `);

  for (const n of notifications) {
    insertNotification.run(n.id, n.userId, n.timestamp.toISOString(), n.send ? 1 : 0);
  }

  // Get attendance logs
  const logs = await prisma.attendanceLog.findMany();
  console.log(`📥 Found ${logs.length} attendance logs`);

  const insertLog = sqlite.prepare(`
    INSERT OR REPLACE INTO attendance_logs 
    (id, "batchId", "userId", "userName", "stuID", status, error, "timeTaken", "processedAt")
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const log of logs) {
    insertLog.run(
      log.id,
      log.batchId || "",
      log.userId || "",
      log.userName || "",
      log.stuID || "",
      log.status || "",
      log.error || "",
      0, // timeTaken not in schema
      log.createdAt?.toISOString() || ""
    );
  }

  sqlite.close();
  console.log(`\n✅ SQLite database created: ${DB_PATH}`);

  // Get file size
  const stats = fs.statSync(DB_PATH);
  console.log(`📦 File size: ${(stats.size / 1024).toFixed(1)} KB`);

  // Upload to S3
  console.log("\n☁️  Uploading to S3...");
  
  const s3 = new S3Client({ region: "ap-south-1" });
  const fileContent = fs.readFileSync(DB_PATH);
  
  await s3.send(new PutObjectCommand({
    Bucket: "attendance-automation-cache",
    Key: "database.db",
    Body: fileContent,
    ContentType: "application/x-sqlite3",
  }));

  console.log("✅ Uploaded to s3://attendance-automation-cache/database.db");
  
  // Clean up local file
  fs.unlinkSync(DB_PATH);
  console.log("\n🎉 Sync complete!");
}

syncToSqliteAndUpload()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
