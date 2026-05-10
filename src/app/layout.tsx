import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { ClerkProvider } from "@clerk/nextjs";
import { PostHogProvider, PostHogPageView } from "@posthog/next";
import { PostHogIdentify } from "@/components/PostHogIdentify";
import { PwaRegister } from "@/components/PwaRegister";
import { Analytics } from "@vercel/analytics/next";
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
  title: "attend — quiet attendance for students",
  description: "Class time should be for learning. attend takes care of the rest.",
  icons: {
    icon: "/icon.png",
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "attend",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // PostHog is optional. When NEXT_PUBLIC_POSTHOG_KEY is not set (e.g. local
  // dev without a PostHog account), bypass the provider entirely so the app
  // still boots. The PostHogIdentify component also no-ops in this state.
  const posthogEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

  const themedChildren = (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );

  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
          suppressHydrationWarning
        >
          {posthogEnabled ? (
            <PostHogProvider
              clientOptions={{ api_host: "/ingest", ui_host: "https://us.posthog.com", respect_dnt: true }}
              bootstrapFlags
            >
              <PostHogPageView />
              <PostHogIdentify />
              {themedChildren}
            </PostHogProvider>
          ) : (
            themedChildren
          )}
          <Analytics />
          <PwaRegister />
        </body>
      </html>
    </ClerkProvider>
  );
}
