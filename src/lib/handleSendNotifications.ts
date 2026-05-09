import { prisma } from "@/lib/prisma";
import { publishAttendanceNotification } from "@/lib/sns";

// Type definition for CAMU user object — only the keys we forward to Lambda.
interface CAMUUserObject {
  PrID: string | number;
  CrID: string | number;
  AcYr: string | number;
  DeptID: string | number;
  SemID: string | number;
  StuID?: string;
  [key: string]: unknown;
}

// CAMU timetable period — fields we read off the response. The real payload
// has many more keys (CAMU is not strictly typed), so we keep an index
// signature for forward-compat without defaulting back to `any`.
interface CAMUTimetablePeriod {
  Periods?: CAMUTimetablePeriod[];
  offQrCdEnbld?: boolean;
  isAttendanceSaved?: boolean;
  start?: string;
  SubNa?: string;
  [key: string]: unknown;
}

// Type definition for user data
interface UserData {
  firstName?: string;
  lastName?: string;
  [key: string]: unknown;
}

// Shape returned by Lambda's /api/internal/get-timetable. Lambda preserves the
// exact CAMU envelope so downstream filtering/sorting/mapping is unchanged.
interface LambdaGetTimetableResponse {
  output?: {
    data?: Array<{ Periods?: CAMUTimetablePeriod[] }>;
  };
}

interface LambdaGetTimetableErrorBody {
  error?: string;
}

// Simple lock for cron job - prevents overlapping executions
let isProcessing = false;

/**
 * Batch J item J2 — fetches the user's day timetable from the Go Lambda's
 * `/api/internal/get-timetable` endpoint. Lambda owns the CAMU cookie + the
 * OAuth refresh path; Next.js no longer touches `User.cookie` from this file.
 *
 * Lambda response shape mirrors the prior direct CAMU call:
 *   { output: { data: [{ Periods: [...] }] } }
 *
 * Failure modes:
 *   - 401   → Lambda's internal refresh-cookie call also failed (terminal for
 *             this cycle). Logged + skipped.
 *   - 409 + {error: "must_repair"} → user's MS refresh token rejected; user
 *             must re-pair via the dashboard. Logged + skipped.
 *   - 5xx / network → transient; logged + skipped (cron retries next tick).
 */
async function fetchTimetableFromLambda(
  userId: string,
  date: string,
  userObject: unknown,
): Promise<LambdaGetTimetableResponse | null> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL;
  const internalKey = process.env.INTERNAL_API_KEY;

  if (!apiBase || !internalKey) {
    console.error(
      "[handleSendNotifications] NEXT_PUBLIC_API_URL or INTERNAL_API_KEY env var missing — cannot fetch timetable",
    );
    return null;
  }

  const url = `${apiBase.replace(/\/$/, "")}/api/internal/get-timetable`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify({ userId, date, userObject }),
      cache: "no-store",
    });
  } catch (err) {
    console.error(
      `[handleSendNotifications] network error calling Lambda get-timetable for user ${userId}:`,
      err,
    );
    return null;
  }

  if (res.status === 401) {
    // Lambda's own refresh-cookie attempt already failed; treat as fatal for
    // this cycle. The dashboard surfaces pairing status separately.
    console.error(
      `[handleSendNotifications] Lambda get-timetable returned 401 for user ${userId} — refresh failed; skipping`,
    );
    return null;
  }

  if (res.status === 409) {
    let body: LambdaGetTimetableErrorBody = {};
    try {
      body = (await res.json()) as LambdaGetTimetableErrorBody;
    } catch {
      // Body parse failure is non-fatal — we already know the status.
    }
    if (body.error === "must_repair") {
      console.warn(
        `[handleSendNotifications] Lambda get-timetable returned 409 must_repair for user ${userId} — user must re-pair; skipping`,
      );
    } else {
      console.warn(
        `[handleSendNotifications] Lambda get-timetable returned 409 for user ${userId}; skipping`,
        body,
      );
    }
    return null;
  }

  if (!res.ok) {
    console.error(
      `[handleSendNotifications] Lambda get-timetable returned ${res.status} for user ${userId}`,
    );
    return null;
  }

  try {
    return (await res.json()) as LambdaGetTimetableResponse;
  } catch (err) {
    console.error(
      `[handleSendNotifications] failed to parse Lambda get-timetable response for user ${userId}:`,
      err,
    );
    return null;
  }
}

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

        // Batch J item J2 — `cookie` is intentionally NOT selected here.
        // Lambda owns the CAMU cookie (read + refresh) for the timetable
        // call; Next.js never touches it from this path. The field still
        // exists in the schema for Lambda's use.
        const user = await prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            stuID: true,
            userObject: true,
            userData: true,
            notificationsEnabled: true,
            telegramNotification: true,
            telegramChatId: true,
          },
        });

        if (!user) {
          console.log("User Not Found");
          continue;
        }

        if (!user.userObject || Object.keys(user.userObject).length === 0) {
          // userObject is the CAMU profile blob captured at pairing time.
          // It MUST exist by the time we reach the notification cron — the
          // pair flow writes it in the same upsert as the cookie. If we land
          // here, the user record is in an unexpected state; skip gracefully
          // rather than re-deriving it from the now-Lambda-owned cookie.
          console.warn(
            `[handleSendNotifications] user ${user.id} has empty userObject — skipping (re-pair to repopulate)`,
          );
          continue;
        }

        console.log("userObject has data");

        const today = new Date();
        const dateStr = today.toISOString().split("T")[0];

        const result = await fetchTimetableFromLambda(
          user.id,
          dateStr,
          user.userObject,
        );

        if (result?.output?.data && result.output.data.length > 0) {
          // Process the timetable data — same shape as the prior direct CAMU
          // call, so downstream filter/sort/map logic is unchanged.
          console.log("Timetable data fetched successfully via Lambda");
          const periods: CAMUTimetablePeriod[] =
            result.output.data.flatMap((item) => item.Periods ?? []);

          const attendedPeriods = periods.filter(
            (period) => period.offQrCdEnbld && period.isAttendanceSaved,
          );

          const sortedAttendedPeriods = attendedPeriods.sort(
            (a, b) =>
              new Date(a.start ?? 0).getTime() -
              new Date(b.start ?? 0).getTime(),
          );

          const attendedSubjects = sortedAttendedPeriods
            .map((period) => period.SubNa)
            .filter((subNa): subNa is string => typeof subNa === "string");

          console.log("Attended Subjects:", attendedSubjects);
          console.log("Last Subject:", attendedSubjects.at(-1));

          // Send Telegram notification via SNS
          if (
            user.notificationsEnabled &&
            user.telegramNotification &&
            user.telegramChatId &&
            attendedSubjects.at(-1)
          ) {
            const userData = user.userData as UserData;
            const camuObj = user.userObject as unknown as CAMUUserObject;
            void camuObj; // typed for forward-compat; not used in SNS payload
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
              attendedSubjects.at(-1),
            );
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
