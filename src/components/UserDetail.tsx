"use client";

/**
 * Account snapshot — content-only.
 *
 * The outer container (border / padding / heading) is provided by the
 * SectionCard wrapper that this component lives inside. We never render a
 * Card here ourselves; doing so produced the box-in-box visual on PC.
 *
 * This component only owns:
 *   - the email value
 *   - the automation StatusPill
 *   - the session StatusPill
 *   - a quiet "Sign out" action in the bottom row
 */

import * as React from "react";
import type { User } from "@/generated/prisma";

import { StatusPill, type StatusTone } from "@/components/dashboard/StatusPill";
import SignOutButton from "./SignOutButton";

interface UserDetailProps {
  userData: User;
}

interface AutomationState {
  label: string;
  tone: StatusTone;
}

/**
 * Map the (inUse, allowed) tuple into a single status pill.
 */
function automationStatus(userData: User): AutomationState {
  if (userData.inUse && userData.allowed) {
    return { label: "Active", tone: "ok" };
  }
  if (userData.inUse && !userData.allowed) {
    return { label: "Waiting for approval", tone: "warn" };
  }
  return { label: "Inactive", tone: "muted" };
}

export default function UserDetail({ userData }: UserDetailProps) {
  const hasData = userData && Object.keys(userData).length > 0;
  if (!hasData) return null;

  const automation = automationStatus(userData);
  const session: AutomationState = userData.cookie
    ? { label: "Connected", tone: "ok" }
    : { label: "Not connected", tone: "muted" };

  return (
    <div className="space-y-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Email
          </dt>
          <dd className="truncate text-sm font-medium text-foreground">
            {userData.email}
          </dd>
        </div>

        <div className="space-y-1.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Automation
          </dt>
          <dd>
            <StatusPill label={automation.label} tone={automation.tone} />
          </dd>
        </div>

        <div className="space-y-1.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Session
          </dt>
          <dd>
            <StatusPill label={session.label} tone={session.tone} />
          </dd>
        </div>
      </dl>

      <div className="flex justify-end border-t border-border/60 pt-4">
        <SignOutButton />
      </div>
    </div>
  );
}
