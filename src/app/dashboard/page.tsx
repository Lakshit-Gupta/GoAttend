import { auth } from "@clerk/nextjs/server";

import { prisma } from "@/lib/prisma";
import UserForm from "@/components/UserForm";
import UserDetail from "@/components/UserDetail";
import { TelegramSettings } from "@/components/TelegramSettings";
import QrScanButton from "@/components/QrScanButton";
import { TopNav } from "@/components/dashboard/TopNav";
import { HeroPanel } from "@/components/dashboard/HeroPanel";
import { SectionCard } from "@/components/dashboard/SectionCard";
import { AttendanceStats } from "@/components/dashboard/AttendanceStats";

export const dynamic = "force-dynamic";

/**
 * Dashboard — operational control panel for the signed-in user.
 *
 * Layout shape (1440×900 reference):
 *
 *   ┌──────────────────── TopNav ───────────────────────┐
 *   │  [ HeroPanel — name + status pill + meta line ]   │
 *   │                                                   │
 *   │  ┌─ Account ─────────┐  ┌─ Connection ─────────┐  │
 *   │  │  email · status   │  │  bookmarklet steps    │  │
 *   │  │  session · sign-  │  │  automation toggle    │  │
 *   │  │  out              │  │  admin tools          │  │
 *   │  └───────────────────┘  └───────────────────────┘  │
 *   │                                                   │
 *   │  ┌── Notifications ─────────────────────────────┐  │
 *   │  │   Telegram setup, full-width                  │  │
 *   │  └───────────────────────────────────────────────┘  │
 *   │                                            [QR FAB]│
 *   └────────────────────────────────────────────────────┘
 *
 * Each piece of content owns ONE container — either the SectionCard wrapper
 * or a slim self-rendered block. Never both. The previous box-in-box look
 * came from inner components rendering their own Card+border on top of the
 * SectionCard; those have been stripped to content-only.
 *
 * Stays a server component: reads `auth()` and the Prisma user. Anything
 * that needs Clerk client hooks lives inside <TopNav />.
 */
export default async function Dashboard() {
  const { userId: clerkId } = await auth();

  let user = null;
  if (clerkId) {
    user = await prisma.user.findUnique({ where: { clerkId } });
  }

  const isAdmin = user?.isAdmin ?? false;

  // Hero status — anonymous, calm, mono.
  const connection = !user
    ? { label: "Loading", tone: "muted" as const }
    : user.cookie
      ? { label: "Connected", tone: "ok" as const }
      : { label: "Not paired", tone: "warn" as const };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TopNav email={user?.email ?? null} isAdmin={isAdmin} />

      <main className="flex-1">
        <div className="mx-auto w-full max-w-6xl space-y-8 px-4 pt-10 pb-32 sm:px-6 sm:pt-14 lg:px-8">
          <HeroPanel
            email={user?.email ?? null}
            status={connection}
            refreshIssuedAt={user?.msRefreshTokenIssuedAt ?? null}
          />

          {/* Two-column row for Account + Connection — fills a PC screen
              comfortably, collapses to a single column on tablets. The
              UserForm side gets a wider visual weight via the description. */}
          <div className="grid gap-6 lg:grid-cols-5">
            {user ? (
              <SectionCard
                className="lg:col-span-2"
                eyebrow="Account"
                title="Your snapshot"
                description="The minimum signed-in identity, plus the current automation state."
              >
                <UserDetail userData={user} />
              </SectionCard>
            ) : null}

            <SectionCard
              className={user ? "lg:col-span-3" : "lg:col-span-5"}
              eyebrow="Connection"
              title="Connect your account"
              description="Pair your college portal account via the bookmarklet to enable automated attendance."
            >
              <UserForm userData={user} />
            </SectionCard>
          </div>

          {/* Attendance % + bunks-left — full width so the per-subject rows
              breathe. Only relevant once a user is paired (the API would
              return an empty array otherwise, but rendering the empty state
              for an unpaired user is just noise). */}
          {user?.cookie ? (
            <SectionCard
              eyebrow="Where you stand"
              title="Attendance & bunks"
              description="Per-subject percentages from your marked periods, and how many more classes you can skip while staying above 75%."
            >
              <AttendanceStats />
            </SectionCard>
          ) : null}

          {/* Notifications — full-width below. Optional, only after pairing. */}
          {user ? (
            <SectionCard
              eyebrow="Notifications"
              title="Quiet pings, when you want them"
              description="Optional — get a sanity-check notification on Telegram each time attendance gets marked for you."
            >
              <TelegramSettings
                user={{
                  telegramChatId: user.telegramChatId,
                  telegramNotification: user.telegramNotification,
                }}
              />
            </SectionCard>
          ) : null}
        </div>
      </main>

      {/* Floating FAB — QrScanButton sets its own `fixed bottom-8 right-8` */}
      <QrScanButton />
    </div>
  );
}
