"use client";

import * as React from "react";

import { Brand } from "@/components/landing/Brand";
import { ThemeToggle } from "@/components/landing/ThemeToggle";
import { Separator } from "@/components/ui/separator";
import { AdminSheet } from "@/components/dashboard/AdminSheet";
import { UserMenu } from "@/components/dashboard/UserMenu";

interface TopNavProps {
  email: string | null;
  isAdmin: boolean;
}

/**
 * Dashboard top navigation. Server-renderable parents can render this
 * directly — it's a client component because the user menu uses Clerk hooks
 * and the admin sheet needs local open-state.
 *
 * Layout: [ Brand wordmark ]                    [ ThemeToggle | UserMenu ]
 */
export function TopNav({ email, isAdmin }: TopNavProps) {
  const [adminOpen, setAdminOpen] = React.useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Brand />

          <nav
            className="flex items-center gap-1 sm:gap-2"
            aria-label="Account"
          >
            <ThemeToggle />
            <Separator orientation="vertical" className="mx-1 h-5" />
            <UserMenu
              email={email}
              isAdmin={isAdmin}
              onOpenAdmin={isAdmin ? () => setAdminOpen(true) : undefined}
            />
          </nav>
        </div>
      </header>

      {isAdmin ? (
        <AdminSheet open={adminOpen} onOpenChange={setAdminOpen} />
      ) : null}
    </>
  );
}

export default TopNav;
