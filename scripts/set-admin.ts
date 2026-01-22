// Usage: npx tsx scripts/set-admin.ts <email> [true|false]
// Example: npx tsx scripts/set-admin.ts e23cseu0992@bennett.edu.in true

import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function setAdmin() {
  const email = process.argv[2];
  const isAdmin = process.argv[3] !== "false"; // Default to true

  if (!email) {
    console.log("Usage: npx tsx scripts/set-admin.ts <email> [true|false]");
    console.log("Example: npx tsx scripts/set-admin.ts user@example.com true");
    process.exit(1);
  }

  try {
    const user = await prisma.user.update({
      where: { email: email.toLowerCase() },
      data: { isAdmin },
      select: { email: true, isAdmin: true },
    });

    console.log(`✅ Updated: ${user.email} - isAdmin: ${user.isAdmin}`);
  } catch (error) {
    // Try case-insensitive search
    const user = await prisma.user.findFirst({
      where: { 
        email: { equals: email, mode: "insensitive" }
      },
    });

    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { isAdmin },
      });
      console.log(`✅ Updated: ${user.email} - isAdmin: ${isAdmin}`);
    } else {
      console.error(`❌ User not found: ${email}`);
    }
  }

  await prisma.$disconnect();
}

setAdmin();
