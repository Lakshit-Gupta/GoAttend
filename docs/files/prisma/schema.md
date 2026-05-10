# schema.prisma

> **Path**: `prisma/schema.prisma`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Postgres (Neon) schema for the app. Four models: `User`, `Notification`, `AttendanceLog`, `UserPeriod`. Generated client emits to `src/generated/prisma`.

## Models

### `User`

Single row per Clerk user. Mixes Clerk identity, legacy email/password fields (kept for rollback), CAMU session state (`cookie`, `cookieExpiresAt`), and the OAuth migration columns.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` cuid | PK |
| `clerkId` | `String` unique | Foreign id from Clerk |
| `email`, `stuID` | `String` unique | Identity from CAMU `logindetails` |
| `password` | `String?` | Legacy pre-OAuth; nullable for OAuth users |
| `userObject` | `Json?` | CAMU `progressionData[0]` flattened (PrID/CrID/AcYr/DeptID/SemID) |
| `userData` | `Json?` | Free-form blob, default `{}` |
| `cookie`, `cookieExpiresAt` | `String?`, `DateTime?` | Current connect.sid + expiry |
| `inUse` | `Boolean` | "AttendanceAutomation" toggle (column name kept for legacy compat) |
| `notificationsEnabled`, `telegramChatId`, `telegramNotification` | various | Notification prefs |
| `isAdmin`, `allowed` | `Boolean` | Authz flags |
| `msRefreshToken` | `String?` | base64(nonce ‖ ct ‖ tag) under per-user DEK |
| `encryptedDEK` | `String?` | base64(nonce ‖ ct ‖ tag) under master key (env) |
| `msRefreshTokenIssuedAt` | `DateTime?` | Cron WHERE: `< now-18h` → refresh due |
| `authMode` | `String` default `"oauth"` | per-user override of `CAMU_AUTH_MODE` |

### `Notification`

`{ id, userId, timestamp, send, message?, type=email }`. Simple notification queue.

### `AttendanceLog`

Per-mark row. `{ id, batchId, userId, userName, stuID, status (default pending), error?, createdAt }`. `@@index([batchId])` powers the `/api/attendance-status/{batchId}` polling endpoint.

### `UserPeriod`

Denormalized per-user enrollment for the class-aware broadcast feature. One row per (user, period) pair.

| Field | Type | Notes |
|---|---|---|
| `id` | `String` cuid | PK |
| `userId` | `String` | FK → `User.id` (no Prisma relation — Lambda owns reads) |
| `periodId` | `String` | CAMU `PeriodId` (per-period unique) |
| `ttId` | `String` | CAMU `TtID` (groups multi-period subjects) |
| `secId`, `subId` | `String` | Section / subject IDs |
| `subName` | `String` | Human-readable subject |
| `staffName?`, `location?`, `crsTyp?` | `String?` | Metadata |
| `startAt`, `endAt` | `DateTime` (UTC) | Period bounds |
| `refreshedAt` | `DateTime @updatedAt` | Cron iteration order |

Indexes:
- `@@unique([userId, periodId])` — upsert key for backfill idempotency
- `@@index([periodId, startAt])` — primary scan-time lookup
- `@@index([ttId, startAt])` — Phase 0 fallback lookup
- `@@index([userId, refreshedAt])` — cron `ORDER BY refreshedAt ASC NULLS FIRST`

## Depends on

- Datasource: Postgres via `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, for migrations).
- Generated client: `src/generated/prisma` (custom output path — required by Vercel build).

## Gotchas

- **`User.inUse` column name is legacy**. Application code reads it as "attendance automation enabled". Don't rename without coordinating with the Go side (`AttendanceAutomation` field maps to `inUse`).
- **`encryptedDEK` lives in Postgres; the master key does NOT.** Master key is env-var only. A DB dump WITHOUT the env file is cryptographically inert.
- **`msRefreshToken` and `encryptedDEK` are independently base64-encoded ciphertexts**. They're nullable so legacy users have NULLs (rather than empty strings).
- **`UserPeriod` has NO Prisma relation to User** — Lambda owns the read path and uses raw SQL via `pgx`. Adding a Prisma relation would make the cron writes 2x slower for no benefit.
- **`@@unique([userId, periodId])` is the upsert key.** Changing it (e.g. to `(userId, ttId)`) breaks backfill idempotency — same period gets duplicated.
- **`stuID @unique` constrains one Clerk account per CAMU student.** Two Clerk users trying to pair the same `stuID` will get a Prisma conflict at upsert time — surfaced as 500 in `camu-pair/route.ts`.
- **`cookieExpiresAt < now+24h` is the cron's proactive-refresh predicate.** Don't shift this without bumping the cron schedule.
- **`msRefreshTokenIssuedAt < now-18h` keeps the MS sliding window alive.** SPA RTs have a 22.9 h sliding window; 18 h gives 4 h of slack.
- **SQLite text-datetime parity**: when this schema is mirrored to SQLite (S3 cache), Go scanners need a `flexibleNullTime` impl because Prisma writes RFC3339-with-Z (memory: `feedback_sqlite_text_datetime.md`).

## Common reasons it gets edited

- New User column (notification toggle, push subscription FK, weekly digest opt-in).
- New model (`PushSubscription` per Track B B3).
- Adding/removing index — verify Lambda's raw SQL plan after.
- Adjusting nullability of legacy fields.
- Schema migration for OAuth/legacy cleanup.
