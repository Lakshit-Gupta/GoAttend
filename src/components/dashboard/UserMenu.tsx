"use client";

import * as React from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { LogOut, ShieldCheck, UserRound } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface UserMenuProps {
  /** Email used in the dashboard label fallback when Clerk's user isn't ready yet. */
  email: string | null;
  /** Whether the signed-in user is an admin — drives the admin row in the menu. */
  isAdmin: boolean;
  /** Optional callback to open the admin sheet from the user menu (admin-only). */
  onOpenAdmin?: () => void;
}

/**
 * Dashboard user menu — avatar trigger + dropdown with email, admin actions,
 * and sign-out. Lives in its own client file so the parent dashboard page
 * can stay a server component.
 */
export function UserMenu({ email, isAdmin, onOpenAdmin }: UserMenuProps) {
  const { signOut } = useClerk();
  const { user } = useUser();

  // Prefer the live Clerk identity (avatar + name) but fall back to whatever
  // the server rendered for first paint and unauth flicker safety.
  const primaryEmail =
    user?.primaryEmailAddress?.emailAddress ?? email ?? "Signed in";
  const displayName = user?.fullName?.trim() || user?.username || primaryEmail;

  const initials = React.useMemo(() => {
    const source = user?.fullName?.trim() || primaryEmail;
    if (!source) return "AT";
    const words = source.split(/[\s@.]+/).filter(Boolean);
    if (words.length === 0) return "AT";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }, [user?.fullName, primaryEmail]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label="Open account menu"
        >
          <Avatar className="h-8 w-8">
            {user?.imageUrl ? (
              <AvatarImage src={user.imageUrl} alt={displayName} />
            ) : null}
            <AvatarFallback className="bg-muted font-mono text-[11px] uppercase">
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <UserRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <span className="truncate">{displayName}</span>
          </div>
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            {primaryEmail}
          </p>
        </DropdownMenuLabel>

        {isAdmin && onOpenAdmin ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onOpenAdmin()}>
              <ShieldCheck className="h-4 w-4" aria-hidden />
              Admin tools
            </DropdownMenuItem>
          </>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => signOut()}
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default UserMenu;
