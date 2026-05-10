"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

import { Button } from "@/components/ui/button";

const DISMISS_KEY = "attend.installPromptDismissed";

// Minimal shape of the BeforeInstallPromptEvent — not in lib.dom yet on every TS version.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  // iPad on iPadOS 13+ reports as Mac; check touch points to disambiguate.
  const isIPadDesktopUA =
    /Macintosh/.test(ua) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(ua) || isIPadDesktopUA;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  // iOS Safari
  const navAny = navigator as Navigator & { standalone?: boolean };
  return navAny.standalone === true;
}

export function InstallPrompt() {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Don't nag users who already installed.
    if (isStandalone()) return;

    // Respect the "don't show again" choice.
    try {
      if (localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // localStorage may throw in privacy mode; just continue.
    }

    if (detectIOS()) {
      setIosHint(true);
      setVisible(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = (remember: boolean) => {
    setVisible(false);
    if (remember) {
      try {
        localStorage.setItem(DISMISS_KEY, "1");
      } catch {
        // ignore
      }
    }
  };

  const install = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        dismiss(true);
      } else {
        setVisible(false);
      }
    } catch {
      setVisible(false);
    } finally {
      setDeferredPrompt(null);
    }
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Install attend to your home screen"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border/60 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex-1 text-sm">
          {iosHint ? (
            <p className="text-foreground">
              Install attend on this device — tap{" "}
              <span className="inline-flex items-center gap-1 font-medium">
                <Share className="h-3.5 w-3.5" aria-hidden /> Share
              </span>
              {" "}then{" "}
              <span className="font-medium">Add to Home Screen</span>.
            </p>
          ) : (
            <p className="text-foreground">
              Install attend for one-tap access from your home screen.
            </p>
          )}
        </div>

        {!iosHint && deferredPrompt ? (
          <Button size="sm" onClick={install} className="shrink-0">
            <Download className="h-4 w-4" aria-hidden />
            Install
          </Button>
        ) : null}

        <Button
          size="sm"
          variant="ghost"
          onClick={() => dismiss(true)}
          className="shrink-0"
          aria-label="Dismiss install prompt"
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

export default InstallPrompt;
