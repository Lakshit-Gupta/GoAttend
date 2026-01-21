import cron from "node-cron";
import axios from "axios";
import { prisma } from "@/lib/prisma";

const isDev = process.env.NODE_ENV === "development";

async function refreshAllUserCookies() {
  if (isDev) {
    console.log("⏭️ Skipping cookie refresh in development mode");
    return;
  }
  
  console.log("🕐 Running cookie refresh...");

  try {
    const users = await prisma.user.findMany();

    for (const user of users) {
      if (!user.email || !user.password) {
        console.log(`Skipping user ${user.clerkId}: missing credentials`);
        continue;
      }

      try {
        const response = await axios.post(
          process.env.NEXT_PUBLIC_CAMU_LOGIN_URL!,
          {
            dtype: "M",
            Email: user.email,
            pwd: user.password,
          }
        );

        const loginDetails = response.data?.output?.data?.logindetails;

        if (loginDetails) {
          await prisma.user.update({
            where: { clerkId: user.clerkId },
            data: {
              userData: loginDetails,
              stuID: loginDetails.Student[0].StuID,
              cookie: response.headers["set-cookie"]?.join("; "),
            },
          });

          console.log(`✅ Refreshed cookie for ${user.email}`);
        } else {
          console.log(
            `⚠️ Invalid login for ${user.email} or something went wrong.`
          );
          console.error("Response data:", response.data);
          console.log("Removing user cookie and password...");
          await prisma.user.update({
            where: { clerkId: user.clerkId },
            data: {
              password: "",
              cookie: null,
            },
          });
        }
      } catch (error) {
        console.error(`❌ Failed to refresh ${user.email}:`, error);
      }
    }

    console.log("🎉 Cookie refresh completed.");
  } catch (error) {
    console.error("❌ Failed to fetch users:", error);
  }
}

// Run once immediately on server start
refreshAllUserCookies();

// Schedule to run weekly on Monday at 1:00 AM
cron.schedule("0 1 * * 1", () => {
  refreshAllUserCookies();
});
