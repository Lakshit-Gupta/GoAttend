# QrScanButton.tsx

> **Path**: `src/components/QrScanButton.tsx`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Floating-action-button QR scanner. Opens a dialog with live camera preview, runs `BarcodeDetector` per animation frame, and on first detection POSTs the value to `/api/scan-broadcast` (with `/api/mark-attendance` fallback). Polls `/api/attendance-status/{batchId}` every 1 s until `pending=0`, displaying per-user mark results.

## Key exports / functions

- `QrScanButton()` (default export) — sole component.
- `enumerateCameras()` — requests permission then lists `videoinput` devices. Loads `localStorage.preferredCameraId`; falls back to environment-facing camera; otherwise first available.
- `handleCameraChange(deviceId)` — persists preference, restarts stream with 300 ms gap so old camera fully releases.
- `handleZoom("in" | "out")` — applies `MediaTrackConstraints.advanced[{zoom}]` (Chromium/Android only — non-standard).
- `startCameraAndScan()` — `getUserMedia` → `BarcodeDetector` → `requestAnimationFrame` loop. On first non-empty `rawValue`: stops scanner, fires `attendance_scan_initiated` PostHog event, POSTs to `/api/scan-broadcast`, falls back to `/api/mark-attendance` on 400/403/404, then either starts polling or surfaces error.
- `startPolling(batchId)` — `setInterval(poll, 1000)`. On `summary.pending===0` fires terminal `attendance_scan_succeeded` / `attendance_scan_failed` PostHog event with full summary.
- `stopCamera()`, `stopPolling()` — cleanup helpers; called from dialog close + unmount.

## Fallback chain

```
QR scanned
  → POST /api/scan-broadcast
       ├─ 200            → start polling
       ├─ 400/403/404    → POST /api/mark-attendance (single-user)
       └─ other / 5xx    → terminal error
```

## Depends on

- Internal: `@/components/ui/button`, `@/components/ui/dialog`.
- External: `lucide-react` (icons), `barcode-detector` (cross-browser polyfill), `@posthog/next` (telemetry).
- Browser APIs: `navigator.mediaDevices`, `MediaTrackCapabilities`/`MediaTrackConstraints`, `BarcodeDetector`, `localStorage`.

## Gotchas

- **`scanningRef.current = false` BEFORE the fetch** in the QR handler — otherwise the rAF loop fires another detection while the network call is in flight and double-marks.
- **`zoom` constraint is Chromium-only.** iOS Safari throws on `applyConstraints({advanced:[{zoom:...}]})` — handler shows "zoom not supported" toast.
- **Camera restart needs the 300 ms gap** in `handleCameraChange`. Without it, `getUserMedia` races the previous track release and `OverconstrainedError` fires.
- **`BarcodeDetector` throws `NotFoundError` when no QR is in the frame.** That's not an error path — silently ignored in the catch.
- **Polling never explicitly stops on success outside `summary.pending===0`.** If the backend ever returns `pending=0` mid-batch then later returns `pending>0`, polling won't restart. Doesn't happen today but worth knowing.
- **No QR value in PostHog payloads** — they can encode URLs/secrets. Only `duration_ms` + `status_summary` + `used_fallback`.
- **`handleZoom` reads `getCapabilities()` per call** — cheap, but if a future browser deprecates that the whole zoom flow breaks silently.
- **`exhaustive-deps` lint disabled in two places** with explanations — don't re-enable without thinking through the rAF/polling re-entry implications.
- **Camera enumeration first asks permission via `getUserMedia`** — that's how `enumerateDevices` returns labeled devices. Closing the dialog without scanning does NOT release that initial stream (it's stopped at the end of `enumerateCameras`).

## Common reasons it gets edited

- New scan-result shape from backend (mirror in `AttendanceEntry` / `AttendanceSummary` interfaces).
- Adding torch / autofocus controls (more Chromium-only constraints).
- Polling interval / max-duration tuning.
- New fallback step in the fetch chain (e.g. retry on 502).
- Switching `barcode-detector` to native `BarcodeDetector` once Safari ships it.
- Telemetry expansion (new PostHog events / properties).
