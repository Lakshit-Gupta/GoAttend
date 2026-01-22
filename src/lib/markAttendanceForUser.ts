import axios from "axios";
import { User } from "@/generated/prisma";

// Return type: true = success, "already_marked" = already recorded, false = failed
export async function markAttendanceForUser(
  user: User,
  qrValue: string
): Promise<boolean | "already_marked"> {
  if (!user.inUse) {
    console.log(`Skipping ${user.stuID}: inUse is false`);
    return false;
  }
  if (!user.stuID) {
    console.log(`Skipping user: missing stuID`);
    return false;
  }
  if (!user.cookie) {
    console.log(`Skipping ${user.stuID}: missing cookie`);
    return false;
  }

  const apiUrl = process.env.NEXT_PUBLIC_RECORD_ATTENDANCE_URL;
  if (!apiUrl) {
    console.error("NEXT_PUBLIC_RECORD_ATTENDANCE_URL is not set!");
    return false;
  }

  console.log(`Marking attendance for ${user.stuID} with QR: ${qrValue.substring(0, 20)}...`);

  try {
    const response = await axios.post(
      apiUrl,
      {
        attendanceId: qrValue,
        StuID: user.stuID,
        offQrCdEnbld: true,
      },
      {
        headers: {
          Cookie: user.cookie,
        },
        timeout: 30000, // 30 second timeout
      }
    );
    
    console.log(`API Response for ${user.stuID}:`, response.status, JSON.stringify(response.data).substring(0, 200));
    
    const responseDataStr = response?.data ? JSON.stringify(response.data) : "";

    // Check for already recorded first
    if (responseDataStr.includes("ATTENDANCE_ALREADY_RECORDED")) {
      console.log(`Attendance already recorded for ${user.stuID}`);
      return "already_marked";
    }

    const isFailed =
      !response ||
      responseDataStr === "" ||
      response.status >= 400 ||
      responseDataStr.includes("ATTENDANCE_NOT_VALID") ||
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
        `✅ Attendance marked for ${user.stuID} at ${new Date().toISOString()}`
      );
      return true;
    }

    console.log(`Unknown response for ${user.stuID}:`, responseDataStr.substring(0, 200));
    return false;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error(`API Error for ${user.stuID}:`, error.response?.status, error.response?.data || error.message);
    } else {
      console.error(`Error marking attendance for ${user.stuID}:`, error);
    }
    return false;
  }
}
