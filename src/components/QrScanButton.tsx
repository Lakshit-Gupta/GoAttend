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
import { QrCodeIcon, ZoomInIcon, ZoomOutIcon, CameraIcon, CheckCircleIcon, XCircleIcon, ClockIcon, AlertCircleIcon } from "lucide-react";
import { BarcodeDetector } from "barcode-detector";

// Types for attendance status
interface AttendanceLogEntry {
  id: string;
  userName: string;
  stuID: string;
  status: "pending" | "success" | "failed" | "already_marked";
  error: string | null;
}

interface AttendanceStatusResponse {
  batchId: string;
  isComplete: boolean;
  summary: {
    total: number;
    pending: number;
    success: number;
    failed: number;
    alreadyMarked: number;
  };
  logs: AttendanceLogEntry[];
}

export default function QrScanButton() {
  const [showQrDialog, setShowQrDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannedText, setScannedText] = useState<string | null>(null);
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [zoom, setZoom] = useState(1);

  // Camera selection state
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);

  // Attendance status polling state
  const [batchId, setBatchId] = useState<string | null>(null);
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatusResponse | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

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

  // Poll for attendance status
  const pollAttendanceStatus = useCallback(async (batchIdToCheck: string) => {
    try {
      const response = await fetch(`/api/attendance-status/${batchIdToCheck}`);
      if (response.ok) {
        const data: AttendanceStatusResponse = await response.json();
        setAttendanceStatus(data);
        
        if (data.isComplete) {
          setIsPolling(false);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
        }
      }
    } catch (err) {
      console.error("Error polling attendance status:", err);
    }
  }, []);

  // Start polling when we have a batchId
  useEffect(() => {
    if (batchId && isPolling) {
      // Initial fetch
      pollAttendanceStatus(batchId);
      
      // Poll every 1 second
      pollingRef.current = setInterval(() => {
        pollAttendanceStatus(batchId);
      }, 1000);
    }

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [batchId, isPolling, pollAttendanceStatus]);

  const handleDialogClose = (open: boolean) => {
    setShowQrDialog(open);
    if (!open) {
      // Reset state when closing
      setBatchId(null);
      setAttendanceStatus(null);
      setIsPolling(false);
    }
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
      await videoTrack.applyConstraints({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        advanced: [{ zoom: newZoom }] as any,
      });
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
    setBatchId(null);
    setAttendanceStatus(null);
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

                try {
                  const response = await fetch("/api/mark-attendance", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ qrValue: value }),
                  });
                  const data = await response.json();
                  if (!response.ok) {
                    setError(data.error || "Failed to mark attendance.");
                  } else {
                    setApiMessage(data.message || "Processing attendance...");
                    // Start polling if we got a batchId
                    if (data.batchId) {
                      setBatchId(data.batchId);
                      setIsPolling(true);
                    }
                  }
                } catch (error) {
                  setError("An unexpected error occurred.");
                  console.error(error);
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
  }, [stopCamera, selectedCameraId, cameras]);

  // Enumerate cameras on mount
  useEffect(() => {
    enumerateCameras();
  }, [enumerateCameras]);

  useEffect(() => {
    if (showQrDialog) {
      startCameraAndScan();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [showQrDialog, startCameraAndScan, stopCamera]);

  // Render status icon based on status
  const renderStatusIcon = (status: string) => {
    switch (status) {
      case "success":
        return <CheckCircleIcon className="w-4 h-4 text-green-500" />;
      case "failed":
        return <XCircleIcon className="w-4 h-4 text-red-500" />;
      case "already_marked":
        return <AlertCircleIcon className="w-4 h-4 text-yellow-500" />;
      case "pending":
      default:
        return <ClockIcon className="w-4 h-4 text-gray-400 animate-pulse" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "success":
        return "Marked";
      case "failed":
        return "Failed";
      case "already_marked":
        return "Already Marked";
      case "pending":
      default:
        return "Processing...";
    }
  };

  return (
    <>
      <Button
        onClick={() => setShowQrDialog(true)}
        className="fixed bottom-8 right-8 rounded-full w-16 h-16 flex items-center justify-center shadow-lg z-50"
      >
        <QrCodeIcon className="size-9" />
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

            {scannedText && (
              <p className="mt-3 text-sm text-green-600 break-all">
                QR Code Scanned
              </p>
            )}
            {apiMessage && (
              <p className="mt-3 text-sm text-blue-600">{apiMessage}</p>
            )}
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

            {/* Attendance Status Display */}
            {attendanceStatus && (
              <div className="mt-4 space-y-3">
                {/* Compact Summary Cards */}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-green-700">
                      {attendanceStatus.summary.success}
                    </div>
                    <div className="text-green-600 text-xs font-medium">
                      ✓ Marked
                    </div>
                  </div>
                  
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-red-700">
                      {attendanceStatus.summary.failed}
                    </div>
                    <div className="text-red-600 text-xs font-medium">
                      ✗ Failed
                    </div>
                  </div>
                  
                  {attendanceStatus.summary.alreadyMarked > 0 && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-yellow-700">
                        {attendanceStatus.summary.alreadyMarked}
                      </div>
                      <div className="text-yellow-600 text-xs font-medium">
                        ⚠ Already Marked
                      </div>
                    </div>
                  )}
                  
                  {attendanceStatus.summary.pending > 0 && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-gray-700">
                        {attendanceStatus.summary.pending}
                      </div>
                      <div className="text-gray-600 text-xs font-medium">
                        ⏳ Processing...
                      </div>
                    </div>
                  )}
                </div>

                {/* Progress Text */}
                <div className="text-center text-sm text-muted-foreground">
                  {attendanceStatus.isComplete ? (
                    <span className="text-green-600 font-medium">
                      ✓ All attendance processed!
                    </span>
                  ) : (
                    <span>
                      Processing {attendanceStatus.summary.total - attendanceStatus.summary.pending}/{attendanceStatus.summary.total} students
                    </span>
                  )}
                </div>

                {/* Collapsible Details */}
                {attendanceStatus.logs.length > 0 && (
                  <details className="group">
                    <summary className="cursor-pointer text-sm text-blue-600 hover:text-blue-700 font-medium text-center list-none">
                      <span className="group-open:hidden">Show Details ↓</span>
                      <span className="hidden group-open:inline">Hide Details ↑</span>
                    </summary>
                    <div className="mt-2 max-h-48 overflow-y-auto space-y-1 border rounded-lg p-2 bg-gray-50">
                      {attendanceStatus.logs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between text-xs py-1.5 px-2 rounded bg-white"
                        >
                          <div className="flex items-center gap-2">
                            {renderStatusIcon(log.status)}
                            <span className="font-medium truncate max-w-[120px]">{log.userName}</span>
                            <span className="text-muted-foreground">
                              {log.stuID}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-medium ${
                              log.status === "success"
                                ? "text-green-600"
                                : log.status === "failed"
                                ? "text-red-600"
                                : log.status === "already_marked"
                                ? "text-yellow-600"
                                : "text-gray-500"
                            }`}
                          >
                            {getStatusLabel(log.status)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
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
                    setBatchId(null);
                    setAttendanceStatus(null);
                    setIsPolling(false);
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
