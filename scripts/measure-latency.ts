// Measure latency to all services
import { PrismaClient } from "../src/generated/prisma";
import axios from "axios";

const prisma = new PrismaClient();

async function measureLatency(name: string, fn: () => Promise<unknown>): Promise<number> {
  const start = Date.now();
  try {
    await fn();
    const duration = Date.now() - start;
    console.log(`  ✅ ${name}: ${duration}ms`);
    return duration;
  } catch (error) {
    const duration = Date.now() - start;
    console.log(`  ❌ ${name}: ${duration}ms (failed: ${error instanceof Error ? error.message.slice(0, 50) : 'error'})`);
    return duration;
  }
}

async function main() {
  console.log("🔍 Measuring latency to all services...\n");
  console.log("📍 Your location: India (assumed)\n");

  // 1. Database latency (Singapore)
  console.log("1️⃣ DATABASE (Neon - Singapore):");
  const dbCold = await measureLatency("Cold start", () => prisma.$queryRaw`SELECT 1`);
  const dbWarm1 = await measureLatency("Warm query 1", () => prisma.$queryRaw`SELECT 1`);
  const dbWarm2 = await measureLatency("Warm query 2", () => prisma.$queryRaw`SELECT 1`);
  const dbWarm3 = await measureLatency("Warm query 3", () => prisma.$queryRaw`SELECT 1`);
  const dbAvgWarm = Math.round((dbWarm1 + dbWarm2 + dbWarm3) / 3);
  console.log(`  📊 Average warm: ${dbAvgWarm}ms\n`);

  // 2. CAMU Login API latency
  console.log("2️⃣ CAMU LOGIN API (Bennett ERP):");
  const camuLogin = await measureLatency("Login endpoint ping", () => 
    axios.post("https://student.bennetterp.camu.in/login/validate", {
      dtype: "M",
      Email: "test@test.com",
      pwd: "test"
    }, { timeout: 10000 })
  );

  // 3. CAMU Attendance API latency
  console.log("\n3️⃣ CAMU ATTENDANCE API:");
  const camuAttendance = await measureLatency("Attendance endpoint ping", () =>
    axios.post("https://student.bennetterp.camu.in/api/Attendance/record-online-attendance", {
      attendanceId: "test",
      StuID: "test",
      offQrCdEnbld: true
    }, { timeout: 10000 })
  );

  // 4. Vercel deployed app (if accessible)
  console.log("\n4️⃣ YOUR VERCEL APP:");
  const vercelPing = await measureLatency("Vercel app ping", () =>
    axios.get("https://z-attendance-automation.vercel.app/api/warmup", { timeout: 15000 })
  );

  // Summary
  console.log("\n" + "=".repeat(50));
  console.log("📊 LATENCY SUMMARY");
  console.log("=".repeat(50));
  console.log(`\nFrom YOUR machine (India):`);
  console.log(`  → Neon DB (Singapore):     ${dbAvgWarm}ms (warm) / ${dbCold}ms (cold)`);
  console.log(`  → CAMU API:                ~${Math.round((camuLogin + camuAttendance) / 2)}ms`);
  console.log(`  → Your Vercel App:         ${vercelPing}ms`);
  
  console.log(`\n📍 CAMU Server Location:`);
  console.log(`  bennetterp.camu.in appears to be hosted in INDIA`);
  console.log(`  (Bennett University uses Indian servers)`);

  console.log(`\n💡 OPTIMAL SETUP for your use case:`);
  console.log(`  Since CAMU is in India, and YOU are in India:`);
  console.log(`  → Vercel: Singapore (sin1) - closest to India`);
  console.log(`  → Neon DB: Singapore - same region as Vercel`);
  console.log(`  → This minimizes: You ↔ Vercel ↔ DB ↔ CAMU`);

  console.log(`\n⏱️ ESTIMATED TOTAL for marking attendance:`);
  const estimatedTotal = dbAvgWarm + Math.round((camuLogin + camuAttendance) / 2);
  console.log(`  DB query + CAMU API ≈ ${estimatedTotal}ms per user`);
  console.log(`  For 4 users (sequential): ~${estimatedTotal * 4}ms`);

  await prisma.$disconnect();
}

main();
