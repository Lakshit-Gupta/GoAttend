"use client";

/**
 * Phase 6 — top-level pairing form.
 *
 * The OAuth Device Code Flow is now the default. The legacy email+password
 * form (which used to be the only option) is hidden behind a
 * "Switch to legacy mode" toggle that ONLY admins can flip — non-admins
 * cannot see or trigger the legacy path.
 *
 * The legacy form still POSTs to `/api/camu-credentials` (untouched in this
 * phase). Once Phase 7 deletes that endpoint, the legacy section will be
 * removed from this component too.
 *
 * The "Automate Attendance" Switch and account-level toggles are kept
 * outside the auth-mode toggle since they're orthogonal.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Eye, EyeOff, Loader, ChevronDown, ChevronUp } from "lucide-react";
import axios from "axios";
import { User } from "@/generated/prisma";
import PairCAMUBookmarklet from "./PairCAMUBookmarklet";
import PairCAMUDeviceFlow from "./PairCAMUDeviceFlow";

export default function UserForm({ userData }: { userData: User | null }) {
  const router = useRouter();
  const isAdmin = userData?.isAdmin ?? false;

  // Whether the admin has chosen to reveal the legacy email+password form.
  // Default false — even for admins, the OAuth flow is primary.
  const [legacyVisible, setLegacyVisible] = useState(false);

  // Device Code Flow is blocked at Bennett's AAD app reg ("Allow public
  // client flows" disabled — AADSTS7000218 on /token). Admins can still
  // expand this to retry it manually if Bennett ever flips the toggle.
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
        `Automation ${value ? "enabled" : "disabled"} successfully!`,
      );
      router.refresh();
      setTimeout(() => setToggleSuccess(""), 3000);
    } catch {
      setToggleError(
        `Failed to ${
          value ? "enable" : "disable"
        } automation. Please try again.`,
      );
    } finally {
      setToggleLoading(false);
    }
  };

  return (
    <div className="w-[80%] max-w-80 mx-auto space-y-4 p-6 m-4 border rounded-lg shadow-sm">
      <h2 className="text-xl font-bold text-center mb-2">Bennett Account</h2>
      <p className="text-xs text-muted-foreground text-center">
        Sign in with your Bennett Microsoft account to connect CAMU.
      </p>

      {/* Primary: bookmarklet pair (Device Code Flow blocked at AAD level) */}
      <PairCAMUBookmarklet />

      {/* Automation toggle */}
      <div className="flex flex-col gap-2 pt-2 border-t">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium">Automate Attendance</Label>
          <Switch
            checked={automateAttendance}
            onCheckedChange={handleToggleAutomate}
            disabled={!userData || toggleLoading}
          />
        </div>
        {toggleError && <p className="text-sm text-red-500">{toggleError}</p>}
        {toggleSuccess && (
          <p className="text-sm text-green-500">{toggleSuccess}</p>
        )}
      </div>

      {/* Admin-gated: Device Code Flow (currently broken at AAD; kept for retry) */}
      {isAdmin && (
        <div className="pt-2 border-t">
          <button
            type="button"
            onClick={() => setDeviceFlowVisible((v) => !v)}
            className="flex items-center justify-between w-full text-xs font-medium text-muted-foreground hover:text-foreground transition"
          >
            <span>Try Device Code Flow (admin, currently blocked)</span>
            {deviceFlowVisible ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {deviceFlowVisible && (
            <div className="mt-3">
              <PairCAMUDeviceFlow />
            </div>
          )}
        </div>
      )}

      {/* Admin-gated: legacy email+password fallback */}
      {isAdmin && (
        <div className="pt-2 border-t">
          <button
            type="button"
            onClick={() => setLegacyVisible((v) => !v)}
            className="flex items-center justify-between w-full text-xs font-medium text-muted-foreground hover:text-foreground transition"
          >
            <span>Switch to legacy mode (admin)</span>
            {legacyVisible ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {legacyVisible && <LegacyAuthForm userData={userData} />}
        </div>
      )}
    </div>
  );
}

/**
 * Legacy email+password sub-form. Posts to /api/camu-credentials (broken
 * upstream against CAMU but preserved for rollback per the plan). The
 * surrounding wrapper is `data-ph-no-capture` so PostHog autocapture
 * doesn't record keystrokes — Phase 8b convention.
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
    () =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && password.length > 0,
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
        setSuccessMessage("Credentials verified successfully!");
        router.refresh();
        setTimeout(() => setSuccessMessage(""), 3000);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      console.error("Error verifying credentials:", err);
      setError(
        err.response?.data?.error ?? "Failed to connect to the server",
      );
    } finally {
      setVerifyLoading(false);
    }
  };

  return (
    <div
      className="space-y-3 mt-3 p-3 rounded-md bg-muted/30 ph-no-capture"
      data-ph-no-capture="true"
    >
      <p className="text-xs text-amber-700 dark:text-amber-400">
        Legacy email + password mode. Broken upstream against CAMU; kept
        as a rollback option only.
      </p>
      <div className="space-y-2">
        <Label htmlFor="legacy-email">Bennett University Email *</Label>
        <Input
          id="legacy-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={error ? "border-red-500" : ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="legacy-password">Password *</Label>
        <div className="relative">
          <Input
            id="legacy-password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={error ? "border-red-500" : ""}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </button>
        </div>
        {error && <p className="text-sm text-red-500 pt-1">{error}</p>}
        {successMessage && (
          <p className="text-sm text-green-500 pt-1">{successMessage}</p>
        )}
      </div>
      <Button
        onClick={handleVerify}
        disabled={!isFormValid || verifyLoading}
        className="w-full"
      >
        {verifyLoading && <Loader className="mr-2 h-4 w-4 animate-spin" />}
        Verify & Save Credentials
      </Button>
    </div>
  );
}
