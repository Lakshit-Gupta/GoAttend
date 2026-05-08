import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { ClerkProvider } from "@clerk/nextjs";
import { PostHogProvider, PostHogPageView } from "@posthog/next";
import { PostHogIdentify } from "@/components/PostHogIdentify";
// ❌ REMOVED: Cron jobs should NOT run in layout (serverless incompatible)
// Use Vercel Cron Jobs instead: /api/cron/notifications and /api/cron/refresh-cookies

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "At",
  description: "Automate your attendance with ease",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
          suppressHydrationWarning
        >
          {/*
            Phase 8b — PostHog product analytics.
            - api_host: '/ingest' routes events through our own origin (see
              next.config.ts rewrites) so ad-blockers don't drop them.
            - respect_dnt: true honours Do-Not-Track.
            - bootstrapFlags: true enables server-side flag evaluation so
              the client SDK starts with flags resolved (no flicker).
          */}
          <PostHogProvider
            clientOptions={{ api_host: "/ingest", ui_host: "https://us.posthog.com", respect_dnt: true }}
            bootstrapFlags
          >
            <PostHogPageView />
            <PostHogIdentify />
            <ThemeProvider
              attribute="class"
              defaultTheme="system"
              enableSystem
              disableTransitionOnChange
            >
              {children}
            </ThemeProvider>
          </PostHogProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
