"use client";

import Link from "next/link";
import { SignedIn, SignedOut } from "@clerk/nextjs";

import { Button } from "@/components/ui/button";
import SignOutButton from "@/components/SignOutButton";

/**
 * Client-side auth-aware nav buttons.
 *
 * Lives in its own file so the parent <Nav /> can stay a server component,
 * while still letting <SignOutButton /> (which uses Clerk hooks) render
 * inside a proper client boundary.
 */
export function NavAuthActions() {
  return (
    <>
      <SignedOut>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/sign-up">Sign up</Link>
        </Button>
      </SignedOut>

      <SignedIn>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">Dashboard</Link>
        </Button>
        <SignOutButton />
      </SignedIn>
    </>
  );
}

export default NavAuthActions;
