"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import AdminWarmupButton from "@/components/AdminWarmupButton";
import GenerateMasterKey from "@/components/admin/GenerateMasterKey";
import { AdminCafeteriaQr } from "@/components/dashboard/AdminCafeteriaQr";

interface AdminSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Admin tools drawer. Replaces the previously floating top-right corner
 * buttons (AdminWarmupButton + GenerateMasterKey) with a quiet Sheet that
 * only admins can trigger from the user menu.
 *
 * The two child components are not modified — they retain all their internal
 * state, side-effects, and dialog-spawning behavior.
 */
export function AdminSheet({ open, onOpenChange }: AdminSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader className="border-b border-border/60 px-6 py-5">
          <SheetTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
            Admin tools
          </SheetTitle>
          <SheetDescription>
            Operator-only utilities. None of these affect normal attendance flow.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          <section className="space-y-3">
            <header>
              <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Database
              </p>
              <h3 className="mt-1 text-sm font-medium">Warm up the database</h3>
              <p className="text-xs text-muted-foreground">
                Wakes the connection pool before a scan window — useful right
                before a class period starts.
              </p>
            </header>
            <AdminWarmupButton />
          </section>

          <section className="space-y-3">
            <header>
              <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Encryption
              </p>
              <h3 className="mt-1 text-sm font-medium">Generate a master key</h3>
              <p className="text-xs text-muted-foreground">
                One-shot generator for a fresh AES-256 key. The value never
                leaves the browser — copy it into your env vars and your
                password manager before closing the dialog.
              </p>
            </header>
            <GenerateMasterKey />
          </section>

          <Separator />

          <section className="space-y-3">
            <header>
              <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                Cafeteria QR
              </p>
              <h3 className="mt-1 text-sm font-medium">Mint a meal QR</h3>
              <p className="text-xs text-muted-foreground">
                Generate a meal QR for any paired user. Pick floor explicitly.
              </p>
            </header>
            <AdminCafeteriaQr />
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default AdminSheet;
