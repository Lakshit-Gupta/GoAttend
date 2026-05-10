import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import { Nav } from "@/components/landing/Nav";
import { Hero } from "@/components/landing/Hero";
import { Capabilities } from "@/components/landing/Capabilities";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Footer } from "@/components/landing/Footer";
import { InstallPrompt } from "@/components/landing/InstallPrompt";

// NOTE (C2 deferred): we'd like to set `export const revalidate = 3600;` and
// drop `auth()` here so the landing is statically regenerated hourly. Tried it
// — `<ClerkProvider>` in the root layout reads cookies on every request, which
// forces this route (and all other "public" routes like /privacy, /terms,
// /disclaimer) into dynamic rendering regardless. Real fix is to hoist
// ClerkProvider into a route-group layout (e.g. (auth)/layout.tsx) so the
// public marketing routes can render statically. Tracked for a later sprint.
export const dynamic = "force-dynamic";

export default async function Home() {
  const { userId } = await auth();

  // Signed-in users land straight in their dashboard.
  if (userId) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Nav />
      <main className="flex-1">
        <Hero />
        <Capabilities />
        <HowItWorks />
      </main>
      <Footer />
      <InstallPrompt />
    </div>
  );
}
