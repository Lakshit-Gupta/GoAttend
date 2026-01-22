import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function checkCookies() {
  const users = await prisma.user.findMany({
    where: { inUse: true },
    select: {
      id: true,
      email: true,
      stuID: true,
      cookie: true,
    },
  });
  
  console.log("Users with automation enabled:");
  users.forEach((u, i) => {
    console.log(`  ${i + 1}. DB ID: ${u.id}`);
    console.log(`     stuID: ${u.stuID}`);
    console.log(`     email: ${u.email}`);
    console.log(`     Cookie: ${u.cookie ? u.cookie.substring(0, 50) + '...' : '❌ NO COOKIE'}`);
    console.log();
  });
  
  const noCookieCount = users.filter(u => !u.cookie).length;
  if (noCookieCount > 0) {
    console.log(`\n⚠️  ${noCookieCount} user(s) have no cookie stored!`);
    console.log("   These users need to verify their CAMU credentials to get a fresh cookie.");
  }
  
  await prisma.$disconnect();
}

checkCookies();
