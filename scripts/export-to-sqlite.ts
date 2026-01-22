#!/usr/bin/env tsx
/**
 * Export Prisma data to SQLite and upload to S3
 * NO PostgreSQL tools required - uses Prisma ORM directly
 */

import { PrismaClient } from "../src/generated/prisma";
import * as fs from "fs";
import * as path from "path";
import Database from "better-sqlite3";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

const prisma = new PrismaClient();

const SQLITE_FILE = "database.db";
const S3_BUCKET = process.env.S3_BUCKET_NAME || "attendance-automation-cache";
const S3_KEY = process.env.S3_SQLITE_KEY || "database.db";
const AWS_REGION = process.env.AWS_REGION || "ap-south-1";

interface User {
  id: string;
  clerkId: string;
  email: string;
  password: string;
  userData: any;
  inUse: boolean;
  stuID: string;
  cookie: string | null;
  whatsappNumber: string | null;
  isAdmin: boolean;
  getNotification: boolean;
  allowed: boolean;
  userObject: any;
  emailNotification: boolean;
  whatsappNotification: boolean;
  createdAt: Date;
}

interface AttendanceLog {
  id: string;
  batchId: string;
  userId: string;
  userName: string;
  stuID: string;
  status: string;
  error: string | null;
  createdAt: Date;
}

interface Notification {
  id: string;
  userId: string;
  timestamp: Date;
  send: boolean;
}

async function exportToSQLite() {
  console.log("🔄 PostgreSQL to SQLite Export (Prisma → SQLite → S3)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  try {
    // Step 1: Fetch data from Prisma
    console.log("📊 Fetching data from PostgreSQL (via Prisma)...");
    
    const users = await prisma.user.findMany({
      select: {
        id: true,
        clerkId: true,
        email: true,
        password: true,
        userData: true,
        inUse: true,
        stuID: true,
        cookie: true,
        whatsappNumber: true,
        isAdmin: true,
        getNotification: true,
        allowed: true,
        userObject: true,
        emailNotification: true,
        whatsappNotification: true,
        createdAt: true,
      }
    }) as User[];

    const attendanceLogs = await prisma.attendanceLog.findMany({
      select: {
        id: true,
        batchId: true,
        userId: true,
        userName: true,
        stuID: true,
        status: true,
        error: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10000, // Last 10k logs
    }) as AttendanceLog[];

    const notifications = await prisma.notification.findMany({
      select: {
        id: true,
        userId: true,
        timestamp: true,
        send: true,
      },
      orderBy: { timestamp: 'desc' },
      take: 5000, // Last 5k notifications
    }) as Notification[];

    console.log(`✅ Fetched ${users.length} users`);
    console.log(`✅ Fetched ${attendanceLogs.length} attendance logs`);
    console.log(`✅ Fetched ${notifications.length} notifications\n`);

    // Step 2: Create SQLite database
    console.log("🗄️  Creating SQLite database...");
    
    // Remove existing file
    if (fs.existsSync(SQLITE_FILE)) {
      fs.unlinkSync(SQLITE_FILE);
    }

    const db = new Database(SQLITE_FILE);

    // Create schema matching actual Prisma schema
    db.exec(`
      CREATE TABLE "User" (
        id TEXT PRIMARY KEY,
        clerkId TEXT NOT NULL,
        email TEXT NOT NULL,
        password TEXT NOT NULL,
        userData TEXT,
        inUse INTEGER NOT NULL DEFAULT 0,
        stuID TEXT NOT NULL,
        cookie TEXT,
        whatsappNumber TEXT,
        isAdmin INTEGER NOT NULL DEFAULT 0,
        getNotification INTEGER NOT NULL DEFAULT 1,
        allowed INTEGER NOT NULL DEFAULT 1,
        userObject TEXT,
        emailNotification INTEGER NOT NULL DEFAULT 1,
        whatsappNotification INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE "AttendanceLog" (
        id TEXT PRIMARY KEY,
        batchId TEXT NOT NULL,
        userId TEXT NOT NULL,
        userName TEXT NOT NULL,
        stuID TEXT NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        createdAt TEXT NOT NULL,
        FOREIGN KEY (userId) REFERENCES "User"(id)
      );

      CREATE TABLE "Notification" (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        send INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (userId) REFERENCES "User"(id)
      );

      CREATE INDEX idx_user_clerk ON "User"(clerkId);
      CREATE INDEX idx_user_email ON "User"(email);
      CREATE INDEX idx_user_stuid ON "User"(stuID);
      CREATE INDEX idx_attendance_batch ON "AttendanceLog"(batchId);
      CREATE INDEX idx_attendance_user ON "AttendanceLog"(userId);
      CREATE INDEX idx_attendance_created ON "AttendanceLog"(createdAt);
      CREATE INDEX idx_notification_user ON "Notification"(userId);
      CREATE INDEX idx_notification_timestamp ON "Notification"(timestamp);
    `);

    console.log("✅ Schema created\n");

    // Step 3: Insert data
    console.log("📥 Inserting data into SQLite...");

    // Insert users
    const insertUser = db.prepare(`
      INSERT INTO "User" (
        id, clerkId, email, password, userData, inUse, stuID, cookie,
        whatsappNumber, isAdmin, getNotification, allowed, userObject,
        emailNotification, whatsappNotification, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((users: User[]) => {
      for (const user of users) {
        insertUser.run(
          user.id,
          user.clerkId,
          user.email,
          user.password,
          JSON.stringify(user.userData),
          user.inUse ? 1 : 0,
          user.stuID,
          user.cookie,
          user.whatsappNumber,
          user.isAdmin ? 1 : 0,
          user.getNotification ? 1 : 0,
          user.allowed ? 1 : 0,
          JSON.stringify(user.userObject),
          user.emailNotification ? 1 : 0,
          user.whatsappNotification ? 1 : 0,
          user.createdAt.toISOString()
        );
      }
    });

    insertMany(users);
    console.log(`✅ Inserted ${users.length} users`);

    // Insert attendance logs
    if (attendanceLogs.length > 0) {
      const insertLog = db.prepare(`
        INSERT INTO "AttendanceLog" (
          id, batchId, userId, userName, stuID, status, error, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertLogsMany = db.transaction((logs: AttendanceLog[]) => {
        for (const log of logs) {
          insertLog.run(
            log.id,
            log.batchId,
            log.userId,
            log.userName,
            log.stuID,
            log.status,
            log.error,
            log.createdAt.toISOString()
          );
        }
      });

      insertLogsMany(attendanceLogs);
      console.log(`✅ Inserted ${attendanceLogs.length} attendance logs`);
    }

    // Insert notifications
    if (notifications.length > 0) {
      const insertNotif = db.prepare(`
        INSERT INTO "Notification" (
          id, userId, timestamp, send
        ) VALUES (?, ?, ?, ?)
      `);

      const insertNotifsMany = db.transaction((notifs: Notification[]) => {
        for (const notif of notifs) {
          insertNotif.run(
            notif.id,
            notif.userId,
            notif.timestamp.toISOString(),
            notif.send ? 1 : 0
          );
        }
      });

      insertNotifsMany(notifications);
      console.log(`✅ Inserted ${notifications.length} notifications`);
    }

    // Optimize
    console.log("\n⚡ Optimizing database...");
    db.exec("VACUUM; ANALYZE;");
    db.close();

    const stats = fs.statSync(SQLITE_FILE);
    const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`✅ SQLite database created (${sizeMB} MB)\n`);

    // Step 4: Upload to S3
    console.log("⬆️  Uploading to S3...");
    console.log(`   Bucket: ${S3_BUCKET}`);
    console.log(`   Key: ${S3_KEY}`);
    console.log(`   Region: ${AWS_REGION}\n`);

    const s3Client = new S3Client({ region: AWS_REGION });
    const fileContent = fs.readFileSync(SQLITE_FILE);

    const command = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: S3_KEY,
      Body: fileContent,
      ContentType: "application/x-sqlite3",
      Metadata: {
        "exported-at": new Date().toISOString(),
        "users": users.length.toString(),
        "logs": attendanceLogs.length.toString(),
        "notifications": notifications.length.toString(),
      }
    });

    await s3Client.send(command);

    console.log("✅ Upload successful!\n");

    // Step 5: Verify
    console.log("🔍 Verifying S3 upload...");
    const { stdout } = await execAsync(`aws s3 ls s3://${S3_BUCKET}/${S3_KEY} --region ${AWS_REGION}`);
    console.log(stdout);

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("🎉 Export complete!\n");
    console.log("📊 Summary:");
    console.log(`   Database: ${SQLITE_FILE} (${sizeMB} MB)`);
    console.log(`   Location: s3://${S3_BUCKET}/${S3_KEY}`);
    console.log(`   Users: ${users.length}`);
    console.log(`   Logs: ${attendanceLogs.length}`);
    console.log(`   Notifications: ${notifications.length}\n`);

    console.log("✅ Next steps:");
    console.log("   1. Your SQLite cache is ready in S3");
    console.log("   2. Deploy your Go Lambda function");
    console.log("   3. Lambda will auto-download from S3 on cold start");
    console.log("   4. Run this script daily to keep cache fresh\n");

  } catch (error) {
    console.error("❌ Export failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the export
exportToSQLite();
