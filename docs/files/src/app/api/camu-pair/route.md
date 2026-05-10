# route.ts (camu-pair)

> **Path**: `src/app/api/camu-pair/route.ts`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Pairing endpoint for the OAuth flow (Path B). Accepts a bookmarklet-captured Microsoft refresh token, proxies it through Lambda's `/api/internal/exchange-ms-token` to do the MS + CAMU exchange from an India IP, then envelope-encrypts the rotated RT and upserts the User row.

## Key exports / functions

- `POST(request)` — single Next.js handler. Six step-blocks separated by `── Step N ──` comments:
  1. Clerk `auth()` → `clerkId` (401 on miss).
  2. Parse JSON body, validate `refreshToken` is a non-empty string.
  3. Load `ENCRYPTION_KEY` env var, decode via `decodeKeyBase64` (500 on miss/malformed).
  4. Call `validateAndExchange` (forwards to Lambda). Map errors: `InvalidGrantError` → 400/401/403 with AADSTS-specific user message; `CamuRejectedError` → 502; `TransientError` → 503.
  5. Extract `email` + `stuID` from `output.data.logindetails`. Compute `userObject = progressionData[0]` (fallback to logindetails).
  6. `encryptForUser` the new RT → `{encryptedDEK, encryptedToken}`. Prisma upsert keyed on `clerkId`. Detect `wasReturning` from existing `msRefreshToken` for cosmetic UX.
- `after()` hook (post-response) — fires `POST /api/internal/refresh-schedule` against Lambda so the new user's first scan-broadcast has UserPeriod data. Failures here are non-fatal (weekly cron will catch up).

## AADSTS code routing

| AADSTS | HTTP | User-facing meaning |
|---|---|---|
| `53003` | 403 | Conditional Access — sign in interactively at office.com first, then re-pair within 10 min |
| `700084` | 401 | SPA RT past hard 24-h lifetime — full MS sign-out then re-pair within 1 min |
| `70008` / `70043` | 400 | RT expired (idled past 22.9 h SPA sliding window) |
| `50034` / `50057` | 403 | Account doesn't exist / disabled |
| (other) | 400 | Generic "re-authenticate" |

## Depends on

- Internal: `@/lib/cryptoServer` (`decodeKeyBase64`, `encryptForUser`), `@/lib/msoauth` (`validateAndExchange`, error classes), `@/lib/prisma`.
- External: `@clerk/nextjs/server` (`auth`), `next/server` (`NextResponse`, `after`).
- Env vars: `ENCRYPTION_KEY`, `MS_TENANT_ID`, `MS_CLIENT_ID`, `NEXT_PUBLIC_API_URL`, `INTERNAL_API_KEY`, `NEXT_PUBLIC_CAMU_LOGIN_URL` (optional).

## Gotchas

- **Plaintext RT never persists.** Encryption happens BEFORE the Prisma upsert — don't move the `encryptForUser` call after the DB write or you risk leaking on a partial failure.
- **`userObject` shape contract**: must carry `PrID/CrID/AcYr/DeptID/SemID` at the TOP LEVEL. Existing handlers (`GetTimetableInternal`, `RefreshScheduleInternal`) and the schedule cron read these without nesting.
- **`after()` failures are silent.** Logging only — by design, a backfill failure must NOT 500 the pair response. The weekly cron is the safety net.
- **Diagnostic log includes RT prefix + suffix only** — never log the full secret. If you add new logging, follow the same redaction shape.
- **`encryptForUser` defaults to LEGACY (unprefixed) format.** Pass `versioned=true` ONLY after `DEK_VERSIONING_ENABLED=true` is set on Lambda env (#28 — both sides flip together or decryption breaks).
- **Re-pair flow is the same upsert.** `wasReturning` detection is cosmetic — don't branch logic on it; both create + update paths take identical fields.
- **MS endpoints are NOT called from this file.** The actual MS `/token` call lives in Lambda (`backend-go-v3/internal/services/msoauth.go`) — this file only orchestrates encryption + DB persist.
- **Conditional Access (AADSTS53003) is the most common failure** when a user's Microsoft session goes stale. Memory: `aadsts53003_conditional_access.md`.

## Common reasons it gets edited

- New AADSTS code needs special-case messaging (extend the if/else ladder).
- DEK versioning rollout (flip the `versioned=true` arg).
- New User column needs population at pair time.
- Backfill trigger changes (e.g. fan out to multiple internal endpoints in `after()`).
- Tightening Clerk session check (e.g. require email verification before pairing).
