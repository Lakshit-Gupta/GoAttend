"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { QrCodeIcon, ZoomInIcon, ZoomOutIcon, CameraIcon, CheckCircleIcon, XCircleIcon, AlertTriangleIcon, LoaderIcon } from "lucide-react";
import { BarcodeDetector } from "barcode-detector";
import { usePostHog } from "@posthog/next";

interface AttendanceEntry {
  id: string;
  userName: string;
  stuID: string;
  status: "pending" | "success" | "failed" | "already_marked";
  error?: string;
}

interface AttendanceSummary {
  total: number;
  success: number;
  failed: number;
  already_marked: number;
  pending: number;
}

interface AttendanceStatusResponse {
  logs: AttendanceEntry[];
  summary: AttendanceSummary;
}

export default function QrScanButton() {
  const [showQrDialog, setShowQrDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannedText, setScannedText] = useState<string | null>(null);
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [zoom, setZoom] = useState(1);

  // Attendance result polling state
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceEntry[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Phase 8b — PostHog instrumentation. We track scan duration from the
  // moment /api/mark-attendance is called until the polling reports
  // pending=0, then emit one final succeeded/failed event with summary.
  const posthog = usePostHog();
  const scanStartRef = useRef<number | null>(null);

  // Camera selection state
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  // Enumerate available cameras
  const enumerateCameras = useCallback(async () => {
    try {
      // Request permission first to get labeled devices
      await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === "videoinput");
      setCameras(videoDevices);
      
      // Try to load saved preference
      const savedCameraId = localStorage.getItem("preferredCameraId");
      if (savedCameraId && videoDevices.some((d) => d.deviceId === savedCameraId)) {
        setSelectedCameraId(savedCameraId);
      } else if (videoDevices.length > 0) {
        // Default to environment camera if available, otherwise first camera
        const envCamera = videoDevices.find((d) => 
          d.label.toLowerCase().includes("back") || 
          d.label.toLowerCase().includes("rear") ||
          d.label.toLowerCase().includes("environment")
        );
        setSelectedCameraId(envCamera?.deviceId || videoDevices[0].deviceId);
      }
    } catch (err) {
      console.error("Failed to enumerate cameras:", err);
    }
  }, []);

  // Save camera preference when changed
  const handleCameraChange = async (deviceId: string) => {
    setSelectedCameraId(deviceId);
    localStorage.setItem("preferredCameraId", deviceId);
    // Restart camera with new selection
    if (showQrDialog) {
      // Stop current camera completely first
      stopCamera();
      // Wait for camera to fully release before starting new one
      await new Promise(resolve => setTimeout(resolve, 300));
      startCameraAndScan();
    }
  };

  const handleDialogClose = (open: boolean) => {
    setShowQrDialog(open);
  };

  const handleZoom = async (direction: "in" | "out") => {
    if (!streamRef.current) return;
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack) return;

    interface MediaTrackCapabilitiesWithZoom extends MediaTrackCapabilities {
      zoom?: {
        max: number;
        min: number;
        step: number;
      };
    }

    const capabilities =
      videoTrack.getCapabilities() as MediaTrackCapabilitiesWithZoom;
    const settings = videoTrack.getSettings();

    // Check if zoom is supported
    if (!capabilities.zoom) {
      setError("Zoom is not supported on this device.");
      return;
    }

    const minZoom = capabilities.zoom?.min ?? 1;
    const maxZoom = capabilities.zoom?.max ?? 1;
    const currentZoom = settings.zoom || 1;

    let newZoom;
    if (direction === "in") {
      newZoom = Math.min(currentZoom * 2, maxZoom);
    } else {
      newZoom = Math.max(currentZoom / 2, minZoom);
    }

    try {
      // `zoom` is implementation-specific (Chromium/Android), not part of the
      // standard MediaTrackConstraintSet — declare locally so we get type
      // safety on the value while signalling the spec gap to the reader.
      type ZoomConstraint = MediaTrackConstraintSet & { zoom?: number };
      const zoomConstraints: MediaTrackConstraints & {
        advanced?: ZoomConstraint[];
      } = {
        advanced: [{ zoom: newZoom }],
      };
      await videoTrack.applyConstraints(zoomConstraints);
      setZoom(newZoom);
    } catch (error) {
      console.error("Error applying zoom:", error);
      setError("Failed to apply zoom.");
    }
  };

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraAndScan = useCallback(async () => {
    setError(null);
    setScannedText(null);
    setApiMessage(null);
    try {
      const constraints: MediaStreamConstraints = {
        video: selectedCameraId 
          ? { deviceId: { exact: selectedCameraId } }
          : { facingMode: { ideal: "environment" } },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();

      // Use BarcodeDetector polyfill (works in all browsers)
      const detector = new BarcodeDetector({ formats: ["qr_code"] });
      scanningRef.current = true;

      const loop = async () => {
        if (!scanningRef.current || !videoRef.current) return;
        try {
          // Only attempt detection when video has enough data
          if (video.readyState >= 2) {
            const barcodes = await detector.detect(video);
            if (barcodes && barcodes.length > 0) {
              const first = barcodes[0];
              const value: string = first.rawValue ?? "";
              if (value) {
                console.log("QR scanned:", value);
                setScannedText(value);
                scanningRef.current = false; // Stop scanning loop

                // Phase 8b — emit scan-initiated event. We don't ship the
                // raw QR value (it can encode a URL/secret); only signal
                // intent so we can compute funnel conversion against the
                // succeeded/failed outcome that follows.
                scanStartRef.current = performance.now();
                posthog?.capture("attendance_scan_initiated", {});

                try {
                  // Batch L: try class-aware broadcast first. On 400 invalid_qr,
                  // 403 scanner_not_enrolled, or 404 no_enrolled_users_for_period
                  // we silently fall back to /api/mark-attendance (single-user)
                  // so a stale UserPeriod cache or unknown QR format doesn't
                  // break the scan. Anything else (200 batch / 5xx / network)
                  // is treated as the final outcome.
                  let usedFallback = false;
                  let response = await fetch("/api/scan-broadcast", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ qrValue: value }),
                  });
                  if (
                    response.status === 400 ||
                    response.status === 403 ||
                    response.status === 404
                  ) {
                    usedFallback = true;
                    response = await fetch("/api/mark-attendance", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ qrValue: value }),
                    });
                  }
                  const data = await response.json();
                  if (!response.ok) {
                    setError(data.error || "Failed to mark attendance.");
                    posthog?.capture("attendance_scan_failed", {
                      duration_ms: scanStartRef.current
                        ? Math.round(performance.now() - scanStartRef.current)
                        : null,
                      status_summary: "request_error",
                      http_status: response.status,
                      used_fallback: usedFallback,
                    });
                    scanStartRef.current = null;
                  } else if (data.batchId) {
                    setApiMessage(
                      usedFallback
                        ? "Processing attendance..."
                        : "Marking attendance for everyone in class...",
                    );
                    startPolling(data.batchId);
                  } else {
                    setApiMessage(data.message || "Attendance marked successfully!");
                    posthog?.capture("attendance_scan_succeeded", {
                      duration_ms: scanStartRef.current
                        ? Math.round(performance.now() - scanStartRef.current)
                        : null,
                      status_summary: "no_batch",
                      used_fallback: usedFallback,
                    });
                    scanStartRef.current = null;
                  }
                } catch (error) {
                  setError("An unexpected error occurred.");
                  console.error(error);
                  posthog?.capture("attendance_scan_failed", {
                    duration_ms: scanStartRef.current
                      ? Math.round(performance.now() - scanStartRef.current)
                      : null,
                    status_summary: "fetch_threw",
                  });
                  scanStartRef.current = null;
                } finally {
                  stopCamera();
                }
                return;
              }
            }
          }
        } catch (e: unknown) {
          // Some implementations throw when no barcode is found; ignore
          const obj = (e ?? {}) as Record<string, unknown>;
          const name = typeof obj.name === "string" ? obj.name : undefined;
          if (name && name !== "NotFoundError") console.error(e);
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (e: unknown) {
      const obj = (e ?? {}) as Record<string, unknown>;
      const name = typeof obj.name === "string" ? obj.name : undefined;
      const message = typeof obj.message === "string" ? obj.message : undefined;
      
      let msg: string;
      if (name === "NotAllowedError") {
        msg = "Camera permission was denied.";
      } else if (name === "NotReadableError" || message?.includes("Could not start video source")) {
        msg = "Camera is in use by another app or couldn't start. Try closing other apps using the camera.";
      } else if (name === "OverconstrainedError") {
        msg = "Selected camera is not available. Try selecting a different camera.";
        // Reset to first available camera
        if (cameras.length > 0) {
          setSelectedCameraId(cameras[0].deviceId);
        }
      } else {
        msg = message || "Failed to start camera.";
      }
      setError(msg);
      stopCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `startPolling` is declared below; `posthog` is a stable provider reference.
  }, [stopCamera, selectedCameraId, cameras]);

  // Poll attendance status
  const startPolling = useCallback((id: string) => {
    setIsPolling(true);
    const poll = async () => {
      try {
        const res = await fetch(`/api/attendance-status/${id}`);
        if (!res.ok) return;
        const data: AttendanceStatusResponse = await res.json();
        setAttendanceLogs(data.logs || []);
        setAttendanceSummary(data.summary || null);

        // Stop polling when no pending entries remain
        if (data.summary && data.summary.pending === 0) {
          setIsPolling(false);
          setApiMessage(null);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }

          // Phase 8b — emit terminal succeeded/failed event with the full
          // batch summary. Treat any successful mark (success or
          // already_marked) as success at the user level; only emit
          // `_failed` when EVERYTHING failed.
          const summary = data.summary;
          const eventName =
            summary.success > 0 || summary.already_marked > 0
              ? "attendance_scan_succeeded"
              : "attendance_scan_failed";
          posthog?.capture(eventName, {
            batchId: id,
            duration_ms: scanStartRef.current
              ? Math.round(performance.now() - scanStartRef.current)
              : null,
            status_summary: {
              total: summary.total,
              success: summary.success,
              failed: summary.failed,
              already_marked: summary.already_marked,
            },
          });
          scanStartRef.current = null;
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    };
    // Immediate first poll
    poll();
    pollingRef.current = setInterval(poll, 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `posthog` is a stable provider reference.
  }, []);

  // Cleanup polling on unmount / dialog close
  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setIsPolling(false);
  }, []);

  // Enumerate cameras on mount
  useEffect(() => {
    enumerateCameras();
  }, [enumerateCameras]);

  useEffect(() => {
    if (showQrDialog) {
      startCameraAndScan();
    } else {
      stopCamera();
      stopPolling();
    }
    return () => {
      stopCamera();
      stopPolling();
    };
  }, [showQrDialog, startCameraAndScan, stopCamera, stopPolling]);

  return (
    <>
      <Button
        onClick={() => setShowQrDialog(true)}
        aria-label="Scan QR code"
        className="fixed bottom-8 right-8 z-50 flex h-16 w-16 items-center justify-center rounded-full shadow-lg ring-1 ring-foreground/10 backdrop-blur supports-[backdrop-filter]:bg-primary/95"
      >
        <QrCodeIcon className="size-8" />
      </Button>

      <Dialog open={showQrDialog} onOpenChange={handleDialogClose}>
        <DialogContent className="max-w-sm sm:max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-center">QR Scanner</DialogTitle>
            <DialogDescription className="text-center">
              Point your camera at a QR code. We&apos;ll stop after the first
              scan.
            </DialogDescription>
          </DialogHeader>

          {/* Camera Selection */}
          {cameras.length > 1 && !scannedText && (
            <div className="mb-4 flex items-center gap-2">
              <CameraIcon className="w-4 h-4 text-muted-foreground" />
              <select
                value={selectedCameraId || ""}
                onChange={(e) => handleCameraChange(e.target.value)}
                className="flex-1 text-sm border rounded-md px-2 py-1.5 bg-background"
              >
                {cameras.map((camera, idx) => (
                  <option key={camera.deviceId} value={camera.deviceId}>
                    {camera.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="w-full">
            {/* Video Preview - hide when scanned */}
            {!scannedText && (
              <div className="relative w-full aspect-[3/4] bg-black/80 rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  className="absolute inset-0 w-full h-full object-cover"
                  playsInline
                  muted
                  autoPlay
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="border-2 border-white/70 rounded-lg w-3/4 h-1/2" />
                </div>
                <div className="absolute bottom-4 right-4 flex gap-2">
                  <Button
                    size="icon"
                    onClick={() => handleZoom("in")}
                    className="rounded-full pointer-events-auto"
                  >
                    <ZoomInIcon />
                  </Button>
                  <Button
                    size="icon"
                    onClick={() => handleZoom("out")}
                    className="rounded-full pointer-events-auto"
                  >
                    <ZoomOutIcon />
                  </Button>
                </div>
              </div>
            )}

            {scannedText && !attendanceSummary && (
              <p className="mt-3 text-sm text-green-600 break-all">
                QR Code Scanned
              </p>
            )}

            {/* Attendance Results Breakdown */}
            {attendanceSummary && (
              <div className="mt-3 space-y-3">
                {/* Summary counts */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-green-50 dark:bg-green-950/30 rounded-lg p-2">
                    <div className="text-xl font-bold text-green-600">{attendanceSummary.success}</div>
                    <div className="text-xs text-green-700 dark:text-green-400">Marked</div>
                  </div>
                  <div className="bg-red-50 dark:bg-red-950/30 rounded-lg p-2">
                    <div className="text-xl font-bold text-red-600">{attendanceSummary.failed}</div>
                    <div className="text-xs text-red-700 dark:text-red-400">Failed</div>
                  </div>
                  <div className="bg-yellow-50 dark:bg-yellow-950/30 rounded-lg p-2">
                    <div className="text-xl font-bold text-yellow-600">{attendanceSummary.already_marked}</div>
                    <div className="text-xs text-yellow-700 dark:text-yellow-400">Already</div>
                  </div>
                </div>

                {isPolling && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <LoaderIcon className="w-3 h-3 animate-spin" />
                    Processing {attendanceSummary.pending} remaining...
                  </div>
                )}

                {/* Per-user status list */}
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {attendanceLogs.map((log) => (
                    <div key={log.id} className="flex items-center gap-2 text-sm py-1 px-2 rounded-md bg-muted/50">
                      {log.status === "success" && <CheckCircleIcon className="w-4 h-4 text-green-600 shrink-0" />}
                      {log.status === "failed" && <XCircleIcon className="w-4 h-4 text-red-600 shrink-0" />}
                      {log.status === "already_marked" && <AlertTriangleIcon className="w-4 h-4 text-yellow-600 shrink-0" />}
                      {log.status === "pending" && <LoaderIcon className="w-4 h-4 text-muted-foreground animate-spin shrink-0" />}
                      <span className="truncate">{log.userName || log.stuID}</span>
                      {log.status === "failed" && log.error && (
                        <span className="text-xs text-red-500 ml-auto shrink-0">({log.error})</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {apiMessage && !attendanceSummary && (
              <p className="mt-3 text-sm text-blue-600">{apiMessage}</p>
            )}
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          </div>

          <div className="mt-4">
            <div className="flex gap-2">
              {!scannedText && (
                <Button
                  onClick={() => {
                    // restart scanning if previously errored
                    stopCamera();
                    startCameraAndScan();
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Restart
                </Button>
              )}
              {scannedText && (
                <Button
                  onClick={() => {
                    setScannedText(null);
                    setApiMessage(null);
                    setAttendanceLogs([]);
                    setAttendanceSummary(null);
                    stopPolling();
                    stopCamera();
                    startCameraAndScan();
                  }}
                  variant="secondary"
                  className="flex-1"
                >
                  Scan again
                </Button>
              )}
              <Button
                onClick={() => setShowQrDialog(false)}
                variant="outline"
                className="flex-1"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
