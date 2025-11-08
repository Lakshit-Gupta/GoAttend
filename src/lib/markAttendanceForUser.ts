import axios from "axios";
import { User } from "@/generated/prisma";
import { qrCache } from "@/lib/qrCache";

export async function markAttendanceForUser(
  user: User,
  qrValue: string
): Promise<boolean> {
  if (!user.inUse || !user.stuID || !user.cookie) return false;

  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_RECORD_ATTENDANCE_URL!,
      {
        attendanceId: qrValue,
        StuID: user.stuID,
        offQrCdEnbld: true,
      },
      {
        headers: {
          Cookie: user.cookie,
        },
      }
    );
    const responseDataStr = response?.data ? JSON.stringify(response.data) : "";

    const isFailed =
      !response ||
      responseDataStr === "" ||
      response.status >= 400 ||
      responseDataStr.includes("ATTENDANCE_NOT_VALID") ||
      responseDataStr.includes("ATTENDANCE_ALREADY_RECORDED") ||
      responseDataStr.includes("Unauthorized") ||
      responseDataStr.includes("API is not open");

    if (isFailed) {
      console.log(
        `Attendance failed for ${user.stuID}:`,
        response?.data ?? response
      );
      return false;
    } else if (responseDataStr.includes("SUCCESS")) {
      console.log(
        `Attendance marked for ${user.stuID} at ${new Date().toISOString()}`
      );
      return true;
    }

    return false;
  } catch (error) {
    console.error(`Error marking attendance for ${user.stuID}:`, error);
    qrCache.remove(qrValue);
    return false;
  }
}
