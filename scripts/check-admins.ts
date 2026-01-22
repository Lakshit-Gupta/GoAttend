import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function checkAdmins() {
  const users = await prisma.user.findMany({
    select: {
      email: true,
      isAdmin: true,
    },
  });
  
  console.log("Users and admin status:");
  users.forEach((u, i) => {
    console.log(`  ${i + 1}. ${u.email} - isAdmin: ${u.isAdmin ? "✅ YES" : "❌ NO"}`);
  });
  
  const adminCount = users.filter(u => u.isAdmin).length;
  if (adminCount === 0) {
    console.log("\n⚠️  No admins found! You need to set at least one user as admin.");
    console.log("   Run: npx tsx scripts/set-admin.ts <email>");
  }
  
  await prisma.$disconnect();
}

checkAdmins();
