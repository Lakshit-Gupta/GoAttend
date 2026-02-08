"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

interface TelegramSettingsProps {
  user: {
    telegramChatId?: string | null;
    telegramNotification: boolean;
  };
}

export function TelegramSettings({ user }: TelegramSettingsProps) {
  const [chatId, setChatId] = useState(user.telegramChatId || "");
  const [enabled, setEnabled] = useState(user.telegramNotification);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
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
        alert("✅ Telegram settings saved!");
      } else {
        alert("❌ Failed to save settings");
      }
    } catch (error) {
      console.error("Error saving Telegram settings:", error);
      alert("❌ Error saving settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle> Telegram Notifications</CardTitle>
        <CardDescription>
          Get attendance notifications on Telegram
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Step 1: Start the Bot</Label>
          <p className="text-sm text-muted-foreground">
            Open Telegram and search for <code className="bg-muted px-1 py-0.5 rounded">@z_attendance_automation_bot</code>
            <br />
            or{" "}
            <a 
              href="https://t.me/z_attend_bot" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-primary underline hover:no-underline"
            >
              click here to talk to the bot
            </a>
            <br />
            Send <code className="bg-muted px-1 py-0.5 rounded">/start</code> to the bot
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="chatId">Step 2: Get Your Chat ID</Label>
          <p className="text-sm text-muted-foreground mb-2">
            The bot will reply with your Chat ID. Copy and paste it below:
          </p>
          <Input
            id="chatId"
            placeholder="123456789"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
          />
        </div>

        <div className="flex items-center space-x-2">
          <Switch
            id="telegram-enabled"
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={!chatId}
          />
          <Label htmlFor="telegram-enabled">
            Enable Telegram Notifications
          </Label>
        </div>

        <Button 
          onClick={handleSave} 
          disabled={saving || !chatId}
          className="w-full"
        >
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </CardContent>
    </Card>
  );
}
