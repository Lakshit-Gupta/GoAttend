import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client.js";
import { publishAttendanceNotification } from "@/lib/sns";
import { getServerPostHog } from "@/lib/posthogServer";
import {
  refreshCookieViaInternalEndpoint,
  type RefreshOutcome,
} from "@/lib/refreshCookie";
import axios, { AxiosError, type AxiosRequestConfig } from "axios";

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

/**
 * Phase 7b — telemetry helper for the lazy-refresh path.
 *
 * Captures `cookie_refresh_required` with `userId`, `outcome`, and `endpoint`
 * (which CAMU axios call triggered the refresh). Soft-fails if PostHog is not
 * configured.
 */
async function captureCookieRefreshEvent(
  userId: string,
  outcome: RefreshOutcome,
  endpoint: "get-student" | "get-student-timetable",
): Promise<void> {
  try {
    const ph = await getServerPostHog();
    if (!ph) return;
    ph.capture({
      distinctId: userId,
      event: "cookie_refresh_required",
      properties: { userId, outcome, endpoint },
    });
  } catch (err) {
    console.error("[handleSendNotifications] PostHog capture failed:", err);
  }
}

/**
 * Phase 7b — detect a CAMU 401 / "Unauthorized" response.
 *
 * CAMU is inconsistent: sometimes it returns HTTP 401, other times a 200 with
 * an "Unauthorized" string in the body. We accept both as the refresh trigger.
 */
function isCamuUnauthorized(err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    if (err.response?.status === 401) return true;
    const data = err.response?.data;
    if (data && JSON.stringify(data).includes("Unauthorized")) return true;
  }
  return false;
}

function responseIndicatesUnauthorized(data: unknown): boolean {
  if (!data) return false;
  try {
    return JSON.stringify(data).includes("Unauthorized");
  } catch {
    return false;
  }
}

/**
 * Phase 7b — POST to a CAMU endpoint with the user's stored cookie, retrying
 * exactly once after a refresh on 401.
 *
 * On a successful refresh, the new cookie is persisted to the User row before
 * the retry. On invalid_grant or transient backend failure, returns the
 * original axios error/response so the caller can decide what to do.
 */
async function camuPostWithRefresh<T>(
  url: string,
  body: unknown,
  userId: string,
  initialCookie: string | null,
  endpoint: "get-student" | "get-student-timetable",
): Promise<{ status: number; data: T } | null> {
  const buildConfig = (cookie: string | null): AxiosRequestConfig => ({
    headers: cookie ? { Cookie: cookie } : {},
  });

  const tryOnce = async (cookie: string | null) => {
    return await axios.post<T>(url, body, buildConfig(cookie));
  };

  // First attempt — may throw AxiosError, may return 200 with "Unauthorized" body.
  let firstResponse: Awaited<ReturnType<typeof tryOnce>> | null = null;
  let firstError: unknown = null;
  try {
    firstResponse = await tryOnce(initialCookie);
    if (!responseIndicatesUnauthorized(firstResponse.data)) {
      return { status: firstResponse.status, data: firstResponse.data };
    }
  } catch (err) {
    firstError = err;
    if (!isCamuUnauthorized(err)) {
      // Non-auth error — bubble up via null and let caller log the original.
      console.error(
        `[handleSendNotifications] CAMU ${endpoint} non-auth error:`,
        err instanceof Error ? err.message : err,
      );
      return null;
    }
  }

  // If we reach here, CAMU rejected our cookie. Trigger lazy refresh.
  console.log(
    `[handleSendNotifications] CAMU ${endpoint} returned Unauthorized for user ${userId}; attempting cookie refresh`,
  );

  const { cookie: newCookie, outcome } =
    await refreshCookieViaInternalEndpoint(userId);

  await captureCookieRefreshEvent(userId, outcome, endpoint);

  if (!newCookie) {
    console.warn(
      `[handleSendNotifications] cookie refresh outcome=${outcome} for user ${userId}; skipping`,
    );
    if (firstError && !firstResponse) {
      // Surface the original axios failure for visibility, then give up.
      const status = (firstError as AxiosError).response?.status ?? 0;
      console.warn(
        `[handleSendNotifications] original ${endpoint} status was ${status}`,
      );
    }
    return null;
  }

  // Persist the new cookie before retrying so a parallel iteration sees it too.
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { cookie: newCookie },
    });
  } catch (err) {
    console.error(
      `[handleSendNotifications] failed to persist refreshed cookie for user ${userId}:`,
      err,
    );
    // Still attempt the retry — the in-memory cookie is good even if the
    // write failed.
  }

  // Retry exactly once with the fresh cookie.
  try {
    const retry = await tryOnce(newCookie);
    if (responseIndicatesUnauthorized(retry.data)) {
      console.error(
        `[handleSendNotifications] CAMU ${endpoint} still Unauthorized after refresh for user ${userId}`,
      );
      return null;
    }
    return { status: retry.status, data: retry.data };
  } catch (err) {
    console.error(
      `[handleSendNotifications] CAMU ${endpoint} retry failed for user ${userId}:`,
      err instanceof Error ? err.message : err,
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

        let user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
          console.log("User Not Found");
          continue;
        }

        if (!user.userObject || Object.keys(user.userObject).length === 0) {
          console.log("userObject is empty or undefined");
          const result = await camuPostWithRefresh<{
            output: { data: Array<{ StuID?: string } & Record<string, unknown>> };
          }>(
            process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_URL!,
            [user.stuID],
            user.id,
            user.cookie,
            "get-student",
          );

          if (
            result &&
            result.status === 200 &&
            result.data?.output?.data?.[0]?.StuID === user.stuID
          ) {
            const updatedUser = await prisma.user.update({
              where: { id: user.id },
              data: {
                userObject: result.data.output
                  .data[0] as unknown as Prisma.InputJsonValue,
              },
            });
            // Re-fetch to ensure we have the latest cookie too (refresh path
            // may have written it under us).
            user = await prisma.user.findUnique({ where: { id: userId } });
            if (!user) {
              console.log("User vanished mid-iteration");
              continue;
            }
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

          const result = await camuPostWithRefresh<{
            output: { data: Array<{ Periods: unknown[] }> };
          }>(
            process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
            timetableBody,
            user.id,
            user.cookie,
            "get-student-timetable",
          );

          if (result && (result.status === 200 || result.data?.output?.data?.length > 0)) {
            // Process the timetable data
            console.log("Timetable data fetched successfully:", result.data);
            const periods = result.data.output.data.flatMap(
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
