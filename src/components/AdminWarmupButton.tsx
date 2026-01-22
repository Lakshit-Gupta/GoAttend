"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import { ZapIcon, CheckCircleIcon, XCircleIcon, LoaderIcon } from "lucide-react";

interface WarmupResponse {
  success: boolean;
  message: string;
  duration: number;
  stats?: {
    totalUsers: number;
    activeUsers: number;
  };
  error?: string;
}

export default function AdminWarmupButton() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<WarmupResponse | null>(null);

  const handleWarmup = async () => {
    setStatus("loading");
    setResult(null);

    try {
      const response = await fetch("/api/warmup", {
        method: "POST",
      });
      const data: WarmupResponse = await response.json();

      if (data.success) {
        setStatus("success");
        setResult(data);
        // Reset to idle after 5 seconds
        setTimeout(() => {
          setStatus("idle");
          setResult(null);
        }, 5000);
      } else {
        setStatus("error");
        setResult(data);
      }
    } catch (error) {
      setStatus("error");
      setResult({
        success: false,
        message: "Network error",
        duration: 0,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        onClick={handleWarmup}
        disabled={status === "loading"}
        variant={status === "success" ? "default" : status === "error" ? "destructive" : "outline"}
        className="flex items-center gap-2"
      >
        {status === "loading" && <LoaderIcon className="w-4 h-4 animate-spin" />}
        {status === "success" && <CheckCircleIcon className="w-4 h-4" />}
        {status === "error" && <XCircleIcon className="w-4 h-4" />}
        {status === "idle" && <ZapIcon className="w-4 h-4" />}
        
        {status === "loading" && "Warming up..."}
        {status === "success" && `Ready! (${result?.duration}ms)`}
        {status === "error" && "Failed"}
        {status === "idle" && "Warm Up DB"}
      </Button>

      {result && status === "success" && result.stats && (
        <div className="text-xs text-muted-foreground text-center">
          <span className="text-green-600">{result.stats.activeUsers} active</span>
          {" / "}
          <span>{result.stats.totalUsers} total users</span>
        </div>
      )}

      {result && status === "error" && (
        <p className="text-xs text-red-500 text-center max-w-[200px]">
          {result.error || result.message}
        </p>
      )}
    </div>
  );
}
