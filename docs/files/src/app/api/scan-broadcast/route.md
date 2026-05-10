# route.ts (scan-broadcast)

> **Path**: `src/app/api/scan-broadcast/route.ts`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Thin Vercel proxy that forwards the scanner's QR payload + their Clerk JWT to Lambda's `/api/scan-broadcast`. Adds per-stage `_timings` (auth / getToken / lambdaCall / total) for performance debugging.

## Key exports / functions

- `POST(request)` — single Next.js handler:
  1. Clerk `auth()` → `clerkId` + `getToken` (401 on miss).
  2. Mint Clerk JWT (`getToken()`) — required by Lambda's `authMiddleware`.
  3. Forward request body verbatim to `${BACKEND_API_URL}/api/scan-broadcast` with `Authorization: Bearer <jwt>`.
  4. Pass through Lambda's status code + body, augmented with `_timings`.
- `BACKEND_API_URL` — `process.env.NEXT_PUBLIC_API_URL` with `http://localhost:3000` fallback for local dev.

## Status pass-through

Lambda's classifications flow through unchanged. The frontend `QrScanButton` reacts to:
- `200` → success, follow `batchId` polling.
- `400 invalid_qr` → fall back to `/api/mark-attendance`.
- `403 scanner_not_enrolled` → fall back to `/api/mark-attendance`.
- `404 no_enrolled_users_for_period` → fall back to `/api/mark-attendance`.
- `5xx` → terminal error.

## Depends on

- Internal: nothing local — pure proxy.
- External: `@clerk/nextjs/server` (`auth`), `next/server` (`NextResponse`).
- Env vars: `NEXT_PUBLIC_API_URL`.

## Gotchas

- **`cache: "no-store"`** is required — otherwise Vercel may dedupe identical broadcast POSTs across users.
- **No body validation.** The QR shape check is Lambda's job; Vercel only adds auth + timing. Don't add validation here without coordinating with Lambda's `is24Hex`.
- **`_timings` ships in BOTH success and error paths.** Consumers (analytics) should treat it as optional.
- **Status code is forwarded verbatim.** Adding business logic that rewrites Lambda's status defeats the fallback chain in `QrScanButton`.
- **502 is reserved for proxy-level failure** (network throw, JSON decode fail). Lambda's own errors come through with their original status.
- **Clerk JWT `getToken()` is the slowest step** (typically 100-300 ms). It's logged separately so we can spot Clerk slowdowns vs. Lambda slowdowns.
- **Don't add request-body re-encoding** — the QR string is already JSON-safe; double-encoding breaks `is24Hex`.

## Common reasons it gets edited

- Adding new error-shape passthroughs.
- Tweaking timing-instrumentation labels.
- Adding request-id propagation header.
- Switching to a different fetch impl (e.g. undici streaming) for very long broadcasts.
