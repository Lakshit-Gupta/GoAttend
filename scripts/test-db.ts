// Run with: npx tsx scripts/test-db.ts
import { PrismaClient } from "../src/generated/prisma";

async function testConnection() {
  console.log("🔍 Testing database connection...\n");
  
  // Check if DATABASE_URL is set
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("❌ DATABASE_URL is not set!");
    console.log("\nMake sure you have a .env file with DATABASE_URL or set it in your environment.");
    process.exit(1);
  }
  
  // Mask the password in the URL for display
  const maskedUrl = dbUrl.replace(/:([^:@]+)@/, ":****@");
  console.log("📍 Database URL:", maskedUrl);
  console.log("📍 Host:", dbUrl.match(/@([^:\/]+)/)?.[1] || "unknown");
  
  const prisma = new PrismaClient({
    log: ["error", "warn"],
  });

  try {
    console.log("\n⏳ Connecting to database...");
    const startTime = Date.now();
    
    // Simple query to test connection
    const result = await prisma.$queryRaw`SELECT 1 as test`;
    
    const duration = Date.now() - startTime;
    console.log(`✅ Connection successful! (${duration}ms)`);
    console.log("   Query result:", result);
    
    // Count users
    console.log("\n📊 Checking data...");
    const userCount = await prisma.user.count();
    console.log(`   Total users: ${userCount}`);
    
    // Check active users (the ones that would be used for attendance)
    const activeUsers = await prisma.user.findMany({
      where: {
        inUse: true,
        allowed: true,
      },
      select: {
        email: true,
        stuID: true,
        inUse: true,
        allowed: true,
        cookie: true,
      },
    });
    
    console.log(`   Active users (inUse=true, allowed=true): ${activeUsers.length}`);
    
    if (activeUsers.length > 0) {
      console.log("\n👥 Active users:");
      activeUsers.forEach((user, i) => {
        console.log(`   ${i + 1}. ${user.email}`);
        console.log(`      stuID: ${user.stuID}`);
        console.log(`      cookie: ${user.cookie ? "✅ Has cookie" : "❌ No cookie"}`);
      });
    } else {
      console.log("\n⚠️  No active users found!");
      console.log("   Users need: inUse=true AND allowed=true AND valid cookie");
      
      // Show all users status
      const allUsers = await prisma.user.findMany({
        select: {
          email: true,
          inUse: true,
          allowed: true,
          cookie: true,
        },
      });
      
      if (allUsers.length > 0) {
        console.log("\n📋 All users status:");
        allUsers.forEach((user, i) => {
          console.log(`   ${i + 1}. ${user.email}`);
          console.log(`      inUse: ${user.inUse ? "✅" : "❌"}, allowed: ${user.allowed ? "✅" : "❌"}, cookie: ${user.cookie ? "✅" : "❌"}`);
        });
      }
    }
    
  } catch (error) {
    console.error("\n❌ Connection failed!");
    console.error("   Error:", error);
    
    if (error instanceof Error) {
      if (error.message.includes("Can't reach database server")) {
        console.log("\n🔧 Possible fixes:");
        console.log("   1. Check if Neon project is suspended (go to console.neon.tech)");
        console.log("   2. Check if DATABASE_URL is correct in Vercel environment variables");
        console.log("   3. The database host might be temporarily unreachable");
      }
      if (error.message.includes("authentication failed")) {
        console.log("\n🔧 Authentication issue:");
        console.log("   1. Password in DATABASE_URL might be wrong");
        console.log("   2. Check Neon dashboard for correct credentials");
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();
