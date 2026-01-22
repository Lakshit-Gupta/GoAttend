import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

async function fixStuIds() {
  // Get all users
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      stuID: true,
    },
  });
  
  console.log("Checking and fixing stuID values:\n");
  
  for (const user of users) {
    // Extract student ID from email (e.g., e23cseu0992@bennett.edu.in -> E23CSEU0992)
    const emailPrefix = user.email.split('@')[0];
    const correctStuId = emailPrefix.toUpperCase();
    
    // Check if current stuID is wrong (MongoDB ObjectID format or doesn't match email)
    const isWrong = !user.stuID || 
                    user.stuID.length === 24 || // MongoDB ObjectID length
                    user.stuID.toLowerCase() !== correctStuId.toLowerCase();
    
    if (isWrong) {
      console.log(`  ${user.email}:`);
      console.log(`    Old stuID: ${user.stuID || '(empty)'}`);
      console.log(`    New stuID: ${correctStuId}`);
      
      await prisma.user.update({
        where: { id: user.id },
        data: { stuID: correctStuId },
      });
      
      console.log(`    ✅ Fixed!`);
    } else {
      console.log(`  ${user.email}: stuID already correct (${user.stuID})`);
    }
  }
  
  console.log("\n✅ All stuID values verified/fixed!");
  
  // Show final state
  console.log("\n--- Final State ---");
  const updatedUsers = await prisma.user.findMany({
    where: { inUse: true },
    select: {
      id: true,
      email: true,
      stuID: true,
    },
  });
  
  updatedUsers.forEach((u, i) => {
    console.log(`  ${i + 1}. ${u.email}`);
    console.log(`     stuID: ${u.stuID}`);
  });
}

fixStuIds()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
