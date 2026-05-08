"use client";

/**
 * Phase 6 — Microsoft Device Code Flow pairing UI.
 *
 * State machine:
 *   idle      → user hasn't started yet; show "Connect Bennett Account" button.
 *   starting  → POST /api/camu-device-init in flight; show spinner.
 *   awaiting  → modal open; user_code + verification_uri displayed; polling.
 *   success   → modal shows "Connected!" + email; auto-close after 2s.
 *   error     → modal shows error + "Try Again" button.
 *
 * Polling strategy:
 *   We poll `/api/camu-device-poll` every `interval` seconds (Microsoft tells
 *   us; default 5s). On `slow_down` we increase the interval by 5s (RFC 8628
 *   recommendation). On `expired` / `denied` / `error` we transition to the
 *   `error` state. On `success` we transition to `success`.
 *
 * The `device_code` is stored only in component state (and round-tripped
 * through the server on each poll). Closing the modal drops it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  KeyRoundIcon,
  CheckIcon,
  XIcon,
  LoaderIcon,
  CopyIcon,
  ExternalLinkIcon,
} from "lucide-react";
import { copyToClipboard } from "@/lib/cryptoBrowser";

type Phase = "idle" | "starting" | "awaiting" | "success" | "error";

interface DeviceInitResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

interface DevicePollResponse {
  status?: "pending" | "slow_down" | "expired" | "denied" | "success" | "error";
  email?: string;
  stuID?: string;
  error?: string;
}

export default function PairCAMUDeviceFlow() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [open, setOpen] = useState(false);
  const [deviceCode, setDeviceCode] = useState<string | null>(null);
  const [userCode, setUserCode] = useState<string | null>(null);
  const [verificationUri, setVerificationUri] = useState<string | null>(null);
  const [pollInterval, setPollInterval] = useState(5);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pairedEmail, setPairedEmail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // We track the polling timer + a "should keep polling" flag in refs so the
  // closures inside setInterval can read the latest values without stale
  // closures.
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingActiveRef = useRef(false);
  const intervalRef = useRef(5);

  // Cleanup on unmount or modal close.
  const stopPolling = useCallback(() => {
    pollingActiveRef.current = false;
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const reset = useCallback(() => {
    stopPolling();
    setDeviceCode(null);
    setUserCode(null);
    setVerificationUri(null);
    setPollInterval(5);
    intervalRef.current = 5;
    setErrorMessage(null);
    setPairedEmail(null);
    setCopied(false);
    setPhase("idle");
  }, [stopPolling]);

  const pollOnce = useCallback(async (code: string) => {
    if (!pollingActiveRef.current) return;
    let resp: Response;
    try {
      resp = await fetch("/api/camu-device-poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_code: code }),
      });
    } catch (err) {
      console.error("[PairCAMUDeviceFlow] poll network error:", err);
      // Treat as transient — schedule another poll.
      schedulePoll(code);
      return;
    }

    let data: DevicePollResponse = {};
    try {
      data = (await resp.json()) as DevicePollResponse;
    } catch {
      // fall through; we'll reschedule below
    }

    if (!pollingActiveRef.current) return;

    switch (data.status) {
      case "pending":
        schedulePoll(code);
        return;
      case "slow_down":
        // RFC 8628: bump interval by 5s and try again.
        intervalRef.current = intervalRef.current + 5;
        setPollInterval(intervalRef.current);
        schedulePoll(code);
        return;
      case "expired":
        stopPolling();
        setErrorMessage(
          data.error ?? "The device code expired. Please try again.",
        );
        setPhase("error");
        return;
      case "denied":
        stopPolling();
        setErrorMessage(data.error ?? "Sign-in was cancelled.");
        setPhase("error");
        return;
      case "success":
        stopPolling();
        setPairedEmail(data.email ?? null);
        setPhase("success");
        // Auto-close after 2s, then refresh the page so server-rendered
        // user data reflects the new pairing.
        setTimeout(() => {
          setOpen(false);
          reset();
          router.refresh();
        }, 2000);
        return;
      case "error":
      default:
        stopPolling();
        setErrorMessage(
          data.error ?? `Pairing failed (HTTP ${resp.status}).`,
        );
        setPhase("error");
        return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- schedulePoll, stopPolling, reset, router are stable refs / fns
  }, [stopPolling, reset, router]);

  const schedulePoll = useCallback(
    (code: string) => {
      if (!pollingActiveRef.current) return;
      pollTimerRef.current = setTimeout(() => {
        pollOnce(code);
      }, intervalRef.current * 1000);
    },
    [pollOnce],
  );

  const handleStart = useCallback(async () => {
    reset();
    setPhase("starting");
    setOpen(true);

    let resp: Response;
    try {
      resp = await fetch("/api/camu-device-init", { method: "POST" });
    } catch (err) {
      console.error("[PairCAMUDeviceFlow] init network error:", err);
      setErrorMessage("Could not contact Microsoft. Try again shortly.");
      setPhase("error");
      return;
    }

    let data: (DeviceInitResponse & { error?: string }) | { error?: string };
    try {
      data = (await resp.json()) as DeviceInitResponse & { error?: string };
    } catch {
      setErrorMessage("Microsoft returned an unexpected response.");
      setPhase("error");
      return;
    }

    if (!resp.ok || !("device_code" in data)) {
      setErrorMessage(
        ("error" in data && data.error) ||
          `Could not start sign-in (HTTP ${resp.status}).`,
      );
      setPhase("error");
      return;
    }

    setDeviceCode(data.device_code);
    setUserCode(data.user_code);
    setVerificationUri(data.verification_uri);
    intervalRef.current = data.interval || 5;
    setPollInterval(intervalRef.current);
    setPhase("awaiting");

    pollingActiveRef.current = true;
    schedulePoll(data.device_code);
  }, [reset, schedulePoll]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!next) {
        // User dismissed modal; cancel any in-flight polling.
        reset();
      }
    },
    [reset],
  );

  const handleCopyCode = useCallback(async () => {
    if (!userCode) return;
    const ok = await copyToClipboard(userCode);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2000);
  }, [userCode]);

  return (
    <>
      <Button
        onClick={handleStart}
        className="w-full flex items-center gap-2"
        disabled={phase === "starting"}
      >
        {phase === "starting" ? (
          <LoaderIcon className="w-4 h-4 animate-spin" />
        ) : (
          <KeyRoundIcon className="w-4 h-4" />
        )}
        Connect Bennett Account
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRoundIcon className="w-5 h-5" />
              Sign in with Microsoft
            </DialogTitle>
            <DialogDescription>
              {phase === "starting" &&
                "Talking to Microsoft…"}
              {phase === "awaiting" &&
                "Open the link below and enter the code to finish signing in."}
              {phase === "success" &&
                "Your Bennett account is connected."}
              {phase === "error" &&
                "Something went wrong while pairing."}
            </DialogDescription>
          </DialogHeader>

          {phase === "starting" && (
            <div className="flex justify-center py-8">
              <LoaderIcon className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {phase === "awaiting" && userCode && verificationUri && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Step 1 — open this link in a new tab
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <a
                    href={verificationUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 rounded-md border bg-muted/50 px-3 py-2 text-sm font-mono break-all hover:underline flex items-center gap-2"
                  >
                    <ExternalLinkIcon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{verificationUri}</span>
                  </a>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Step 2 — enter this code
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex-1 rounded-md border bg-muted/50 px-4 py-3 text-center font-mono text-2xl tracking-widest select-all">
                    {userCode}
                  </div>
                  <Button
                    type="button"
                    onClick={handleCopyCode}
                    variant={copied ? "default" : "outline"}
                    size="icon"
                    aria-label="Copy code"
                  >
                    {copied ? (
                      <CheckIcon className="w-4 h-4" />
                    ) : (
                      <CopyIcon className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderIcon className="w-4 h-4 animate-spin" />
                Waiting for sign-in… (polling every {pollInterval}s)
              </div>
            </div>
          )}

          {phase === "success" && (
            <div className="flex flex-col items-center gap-3 py-6">
              <div className="rounded-full bg-green-100 dark:bg-green-950/40 p-3">
                <CheckIcon className="w-8 h-8 text-green-600" />
              </div>
              <p className="text-base font-medium">Connected!</p>
              {pairedEmail && (
                <p className="text-sm text-muted-foreground">{pairedEmail}</p>
              )}
            </div>
          )}

          {phase === "error" && (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="rounded-full bg-red-100 dark:bg-red-950/40 p-3">
                <XIcon className="w-8 h-8 text-red-600" />
              </div>
              <p className="text-sm text-center text-red-600">
                {errorMessage ?? "Pairing failed."}
              </p>
            </div>
          )}

          <DialogFooter className="gap-2">
            {phase === "error" && (
              <Button type="button" onClick={handleStart}>
                Try Again
              </Button>
            )}
            {(phase === "awaiting" || phase === "error") && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => handleOpenChange(false)}
              >
                Close
              </Button>
            )}
          </DialogFooter>

          {/*
            Hidden state-debug so devCode being unused doesn't trip
            no-unused-vars; we keep deviceCode in state so that a future
            "Resume polling on remount" feature can read it without a
            re-init round-trip to Microsoft.
          */}
          <span className="sr-only" aria-hidden>
            {deviceCode ? "polling-active" : "no-code"}
          </span>
        </DialogContent>
      </Dialog>
    </>
  );
}
