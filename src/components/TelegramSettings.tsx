"use client";

/**
 * Notifications opt-in — content-only.
 *
 * Lives inside a SectionCard which provides the eyebrow, title, and border.
 * No own Card or heading here — that produced the box-in-box appearance.
 *
 * The Telegram bot username and helper link are kept verbatim because they're
 * the canonical bot for this app, not an institution name. Users have to
 * actually message that bot to get a chat ID.
 */

import { useState } from "react";
import { Loader, MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { StatusPill } from "@/components/dashboard/StatusPill";

interface TelegramSettingsProps {
  user: {
    telegramChatId?: string | null;
    telegramNotification: boolean;
  };
}

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "ok" }
  | { kind: "error"; message: string };

export function TelegramSettings({ user }: TelegramSettingsProps) {
  const [chatId, setChatId] = useState(user.telegramChatId || "");
  const [enabled, setEnabled] = useState(user.telegramNotification);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });

  const handleSave = async () => {
    setSave({ kind: "saving" });
    try {
      const response = await fetch("/api/user/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegramChatId: chatId,
          telegramNotification: enabled,
        }),
      });

      if (response.ok) {
        setSave({ kind: "ok" });
        setTimeout(() => setSave({ kind: "idle" }), 3000);
      } else {
        setSave({ kind: "error", message: "Failed to save settings." });
      }
    } catch (error) {
      console.error("Error saving Telegram settings:", error);
      setSave({ kind: "error", message: "Couldn't reach the server." });
    }
  };

  const status = enabled && chatId
    ? { label: "Enabled", tone: "ok" as const }
    : chatId
      ? { label: "Paused", tone: "muted" as const }
      : { label: "Off", tone: "muted" as const };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircle className="h-4 w-4" aria-hidden />
          Telegram
        </div>
        <StatusPill label={status.label} tone={status.tone} />
      </div>

      <div className="space-y-3">
        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          Step 1 — start the bot
        </p>
        <p className="text-sm text-muted-foreground">
          Open Telegram and message{" "}
          <a
            href="https://t.me/z_attend_bot"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-foreground underline-offset-2 hover:underline"
          >
            @z_attend_bot
          </a>
          . Send <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">/start</code>
          {" "}and copy the chat ID it replies with.
        </p>
      </div>

      <div className="space-y-2">
        <Label
          htmlFor="chatId"
          className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase"
        >
          Step 2 — paste chat ID
        </Label>
        <Input
          id="chatId"
          placeholder="123456789"
          value={chatId}
          onChange={(e) => setChatId(e.target.value)}
          className="font-mono text-sm"
        />
      </div>

      <div className="flex items-center justify-between gap-4 rounded-md border border-border/60 bg-muted/30 px-4 py-3">
        <Label htmlFor="telegram-enabled" className="text-sm font-medium">
          Send me a ping when attendance is marked
        </Label>
        <Switch
          id="telegram-enabled"
          checked={enabled}
          onCheckedChange={setEnabled}
          disabled={!chatId}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-[1rem] text-xs">
          {save.kind === "ok" ? (
            <span className="font-mono text-emerald-600 dark:text-emerald-400">
              Settings saved.
            </span>
          ) : null}
          {save.kind === "error" ? (
            <span className="text-destructive">{save.message}</span>
          ) : null}
        </div>
        <Button
          onClick={handleSave}
          disabled={save.kind === "saving" || !chatId}
          className="sm:min-w-[140px]"
        >
          {save.kind === "saving" ? (
            <>
              <Loader className="mr-2 h-4 w-4 animate-spin" />
              Saving
            </>
          ) : (
            "Save settings"
          )}
        </Button>
      </div>
    </div>
  );
}
