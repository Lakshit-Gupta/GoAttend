import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublicRoute = createRouteMatcher([
  "/", // Public landing page
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)", // Allow all webhook routes including Clerk's
]);
const isApiRoute = createRouteMatcher(["/api/(.*)"]);

// Routes a signed-in user has no business visiting. Without this redirect,
// /sign-in renders an empty AuthFormShell because SignIn.Root sees the active
// Clerk session and refuses to render any <SignIn.Step> — the user sees
// "everything except the email/password fields". Send them to /dashboard
// instead. /sign-up gets the same treatment for symmetry.
const isAuthOnlyForGuests = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) {
    if (isAuthOnlyForGuests(request)) {
      const session = await auth();
      if (session.userId) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
      }
    }
    return;
  }
  const session = await auth();
  if (!session.userId) {
    if (isApiRoute(request)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        {
          status: 401,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
            Pragma: "no-cache",
          },
        },
      );
    }
    await auth.protect();
    return;
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
