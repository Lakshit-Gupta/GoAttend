import React from "react";

import { AuthBrandPanel } from "@/components/auth/AuthBrandPanel";

/**
 * Split-screen auth shell.
 *
 * Desktop (lg+):   [ brand panel | form column ]   50/50 grid
 * Mobile/tablet:   brand strip on top, form below — single column
 *
 * The form column intentionally has no card wrapper — the page-level Clerk
 * Elements components keep their own <Card>, and we just give them a centered,
 * comfortably-padded slot to live in.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen w-full grid-rows-[auto_1fr] bg-background text-foreground lg:grid-cols-2 lg:grid-rows-1">
      <AuthBrandPanel />
      <main className="flex w-full items-center justify-center px-4 py-10 sm:px-6 lg:py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
