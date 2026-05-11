"use client";

/**
 * Pairing form — content-only.
 *
 * The outer SectionCard wrapper supplies the eyebrow, title, description, and
 * border. This component only renders:
 *   - the bookmarklet pairing UI (default)
 *   - the automation toggle
 *   - admin-only legacy fallbacks (collapsed by default)
 *
 * No own border / max-w / centering — the page-level layout owns width,
 * and the section header lives in SectionCard.
 *
 * All institution-specific copy ("Bennett", "CAMU") has been replaced with
 * anonymous wording. The underlying API endpoints still talk to the right
 * upstream — only the user-facing strings changed.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader,
} from "lucide-react";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { User } from "@/generated/prisma";
import PairCAMUBookmarklet from "./PairCAMUBookmarklet";
import PairCAMUExtension from "./PairCAMUExtension";
import PairCAMUDeviceFlow from "./PairCAMUDeviceFlow";

export default function UserForm({ userData }: { userData: User | null }) {
  const router = useRouter();
  const isAdmin = userData?.isAdmin ?? false;

  // Whether the admin has chosen to reveal the legacy email+password form.
  // Default false — even for admins, the OAuth flow is primary.
  const [legacyVisible, setLegacyVisible] = useState(false);

  // Device Code Flow is blocked at the upstream AAD app reg ("Allow public
  // client flows" disabled — AADSTS7000218 on /token). Admins can still
  // expand this to retry it manually if it ever gets re-enabled.
  const [deviceFlowVisible, setDeviceFlowVisible] = useState(false);

  // Automation toggle — orthogonal to auth mode.
  const [automateAttendance, setAutomateAttendance] = useState(
    userData?.inUse ?? false,
  );
  const [toggleLoading, setToggleLoading] = useState(false);
  const [toggleError, setToggleError] = useState("");
  const [toggleSuccess, setToggleSuccess] = useState("");

  const handleToggleAutomate = async (value: boolean) => {
    setToggleLoading(true);
    setToggleError("");
    setToggleSuccess("");
    try {
      await axios.post("/api/toggle-attendance-automation", { inUse: value });
      setAutomateAttendance(value);
      setToggleSuccess(
        `Automation ${value ? "enabled" : "disabled"} successfully.`,
      );
      router.refresh();
      setTimeout(() => setToggleSuccess(""), 3000);
    } catch {
      setToggleError(
        `Failed to ${value ? "enable" : "disable"} automation. Please try again.`,
      );
    } finally {
      setToggleLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary path: extension (reliable on hostile portals). */}
      <PairCAMUExtension />

      <details className="group rounded-md border border-border/60 px-3 py-2">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          Don&rsquo;t want to install an extension? Use the bookmarklet
          (manual copy-paste fallback)
        </summary>
        <div className="mt-3">
          <PairCAMUBookmarklet />
        </div>
      </details>

      {/* Automation toggle — kept visually distinct via a subtle top border. */}
      <div className="space-y-2 border-t border-border/60 pt-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">Automate attendance</Label>
            <p className="text-xs text-muted-foreground">
              Once paired, leave this on. Anyone scanning the QR will mark you
              present.
            </p>
          </div>
          <Switch
            checked={automateAttendance}
            onCheckedChange={handleToggleAutomate}
            disabled={!userData || toggleLoading}
            aria-label="Automate attendance"
          />
        </div>
        {toggleError ? (
          <p className="text-xs text-destructive">{toggleError}</p>
        ) : null}
        {toggleSuccess ? (
          <p className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
            {toggleSuccess}
          </p>
        ) : null}
      </div>

      {/* Admin-gated fallbacks — collapsed by default, quiet styling. */}
      {isAdmin ? (
        <div className="space-y-3 border-t border-border/60 pt-5">
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Admin tools
          </p>

          <details
            open={deviceFlowVisible}
            onToggle={(e) => setDeviceFlowVisible((e.target as HTMLDetailsElement).open)}
            className="rounded-md border border-border/60 bg-muted/30"
          >
            <summary className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">
              <span>Device code flow (currently blocked upstream)</span>
              {deviceFlowVisible ? (
                <ChevronUp className="h-3 w-3" aria-hidden />
              ) : (
                <ChevronDown className="h-3 w-3" aria-hidden />
              )}
            </summary>
            <div className="border-t border-border/60 p-3">
              <PairCAMUDeviceFlow />
            </div>
          </details>

          <details
            open={legacyVisible}
            onToggle={(e) => setLegacyVisible((e.target as HTMLDetailsElement).open)}
            className="rounded-md border border-border/60 bg-muted/30"
          >
            <summary className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">
              <span>Legacy email + password (rollback only)</span>
              {legacyVisible ? (
                <ChevronUp className="h-3 w-3" aria-hidden />
              ) : (
                <ChevronDown className="h-3 w-3" aria-hidden />
              )}
            </summary>
            <div className="border-t border-border/60 p-3">
              <LegacyAuthForm userData={userData} />
            </div>
          </details>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Legacy email+password sub-form. Posts to /api/camu-credentials (broken
 * upstream — preserved for rollback per the migration plan). The
 * surrounding wrapper is `data-ph-no-capture` so PostHog autocapture
 * doesn't record keystrokes — Phase 8b convention.
 *
 * User-facing copy is anonymised — no institution names appear.
 */
function LegacyAuthForm({ userData }: { userData: User | null }) {
  const router = useRouter();
  const [email, setEmail] = useState(userData?.email ?? "");
  const [password, setPassword] = useState(userData?.password ?? "");
  const [showPassword, setShowPassword] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isFormValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && password.length > 0,
    [email, password],
  );

  const handleVerify = async () => {
    setVerifyLoading(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await axios.post("/api/camu-credentials", {
        email,
        password,
      });
      if (response.data.message === "Correct credentials") {
        setSuccessMessage("Credentials verified successfully.");
        router.refresh();
        setTimeout(() => setSuccessMessage(""), 3000);
      }
    } catch (err) {
      console.error("Error verifying credentials:", err);
      const message = axios.isAxiosError<{ error?: string }>(err)
        ? err.response?.data?.error
        : err instanceof Error
          ? err.message
          : undefined;
      setError(message ?? "Failed to connect to the server");
    } finally {
      setVerifyLoading(false);
    }
  };

  return (
    <div
      className="space-y-3 ph-no-capture"
      data-ph-no-capture="true"
    >
      <p className="font-mono text-[10px] tracking-wider text-amber-600 uppercase dark:text-amber-400">
        Rollback path · broken upstream
      </p>
      <div className="space-y-2">
        <Label htmlFor="legacy-email">Portal email</Label>
        <Input
          id="legacy-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={error ? "border-destructive" : ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="legacy-password">Password</Label>
        <div className="relative">
          <Input
            id="legacy-password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={error ? "border-destructive" : ""}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {error ? (
          <p className="text-xs text-destructive pt-1">{error}</p>
        ) : null}
        {successMessage ? (
          <p className="font-mono text-xs text-emerald-600 dark:text-emerald-400 pt-1">
            {successMessage}
          </p>
        ) : null}
      </div>
      <Button
        onClick={handleVerify}
        disabled={!isFormValid || verifyLoading}
        className="w-full"
      >
        {verifyLoading ? (
          <Loader className="mr-2 h-4 w-4 animate-spin" />
        ) : null}
        Verify and save credentials
      </Button>
    </div>
  );
}
