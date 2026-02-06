import { prisma } from "@/lib/prisma";
import { publishAttendanceNotification } from "@/lib/sns";
import axios from "axios";

// Type definition for CAMU user object
interface CAMUUserObject {
  PrID: string | number;
  CrID: string | number;
  AcYr: string | number;
  DeptID: string | number;
  SemID: string | number;
  StuID?: string;
  [key: string]: unknown;
}

// Type definition for user data
interface UserData {
  firstName?: string;
  lastName?: string;
  [key: string]: unknown;
}

// Simple lock for cron job - prevents overlapping executions
let isProcessing = false;

export const handleSendNotifications = async () => {
  // If already processing, skip this execution
  if (isProcessing) {
    console.log("⏭️ Skipping execution - previous job still running");
    return;
  }

  // Set lock
  isProcessing = true;

  console.log("🔔 Starting notification processing...");
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        send: false,
      },
    });

    for (const notification of notifications) {
      try {
        const { userId, timestamp } = notification;
        if (!userId || !timestamp) {
          console.error("Invalid job data:", notification);
          continue;
        }

        console.log("📨 Processing notification:", notification);

        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
          console.log("User Not Found");
          continue;
        }

        if (!user.userObject || Object.keys(user.userObject).length === 0) {
          console.log("userObject is empty or undefined");
          const response = await axios.post(
            process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_URL!,
            [user.stuID],
            { headers: { Cookie: user.cookie } }
          );
          if (
            response.status == 200 &&
            response.data.output.data[0].StuID === user.stuID
          ) {
            user.userObject = response.data.output.data[0];
            const updatedUser = await prisma.user.update({
              where: { id: user.id },
              data: { userObject: response.data.output.data[0] },
            });

            user.userObject = updatedUser.userObject;
          } else {
            console.log("Failed to fetch userObject");
            return;
          }
        }

        if (user.userObject && Object.keys(user.userObject).length > 0) {
          console.log("userObject has data");

          const today = new Date();
          const dateStr = today.toISOString().split("T")[0];
          const timeStr = today.toLocaleString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          }).replace(/\//g, '-');

          const timetableBody = {
            PrID: (user.userObject as CAMUUserObject).PrID,
            CrID: (user.userObject as CAMUUserObject).CrID,
            AcYr: (user.userObject as CAMUUserObject).AcYr,
            DeptID: (user.userObject as CAMUUserObject).DeptID,
            SemID: (user.userObject as CAMUUserObject).SemID,
            start: dateStr,
            end: dateStr,
            usrTime: timeStr,
            schdlTyp: "slctdSchdl",
            isShowCancelledPeriod: true,
            isFromTt: true
          };

          const response = await axios.post(
            process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
            timetableBody,
            { headers: { Cookie: user.cookie } }
          );

          if (response.status === 200 || response.data.output.data.length > 0) {
            // Process the timetable data
            console.log("Timetable data fetched successfully:", response.data);
            const periods = response.data.output.data.flatMap(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (item: any) => item.Periods
            );

            const attendedPeriods = periods.filter(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (period: any) => period.offQrCdEnbld && period.isAttendanceSaved
            );

            const sortedAttendedPeriods = attendedPeriods.sort(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (a: any, b: any) =>
                new Date(a.start).getTime() - new Date(b.start).getTime()
            );

            const attendedSubjects = sortedAttendedPeriods.map(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (period: any) => period.SubNa
            );

            console.log("Attended Subjects:", attendedSubjects);
            console.log("Last Subject:", attendedSubjects.at(-1));

            // Send Telegram notification via SNS
            if (user.notificationsEnabled && user.telegramNotification && user.telegramChatId && attendedSubjects.at(-1)) {
              const userData = user.userData as UserData;
              await publishAttendanceNotification({
                userId: user.id,
                name: `${userData?.firstName || ""} ${userData?.lastName || ""}`.trim(),
                studentId: user.stuID,
                status: "success",
                timestamp: new Date(timestamp).toISOString(),
                batchId: notification.id,
                telegramChatId: user.telegramChatId,
              });
              console.log(
                "Telegram notification sent via SNS",
                attendedSubjects.at(-1)
              );
            }
          }
        }
        await prisma.notification.update({
          where: { id: notification.id },
          data: { send: true },
        });
      } catch (error) {
        console.error("Error fetching timetable data:", error);
      }
    }
  } catch (error) {
    console.error("Error sending notifications:", error);
  } finally {
    // Always release the lock
    isProcessing = false;
  }
};
