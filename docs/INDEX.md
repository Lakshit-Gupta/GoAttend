# Documentation Index

> Last reviewed: 2026-05-10

This index lists per-file docs for the critical-path files in this repo.
Each PR that touches a documented file MUST also update its sibling `.md`
(at minimum: bump the "Last reviewed" date).

## Files

| File | Doc | What it does |
|---|---|---|
| `src/app/api/camu-pair/route.ts` | [docs/files/src/app/api/camu-pair/route.md](files/src/app/api/camu-pair/route.md) | OAuth pairing endpoint (envelope-encrypts rotated RT, upserts User row, fires post-pair backfill) |
| `src/app/api/scan-broadcast/route.ts` | [docs/files/src/app/api/scan-broadcast/route.md](files/src/app/api/scan-broadcast/route.md) | Vercel proxy for class-aware QR broadcast |
| `src/lib/msoauth.ts` | [docs/files/src/lib/msoauth.md](files/src/lib/msoauth.md) | Pair-time TS client to Lambda's MS+CAMU exchange |
| `src/lib/cryptoServer.ts` | [docs/files/src/lib/cryptoServer.md](files/src/lib/cryptoServer.md) | AES-256-GCM envelope encryption (Go parity) |
| `src/components/QrScanButton.tsx` | [docs/files/src/components/QrScanButton.md](files/src/components/QrScanButton.md) | Camera + scan flow + scan-broadcast/mark-attendance fallback chain |
| `prisma/schema.prisma` | [docs/files/prisma/schema.md](files/prisma/schema.md) | DB schema (User, Notification, AttendanceLog, UserPeriod) |

## Maintenance discipline

- "Last reviewed" = the date someone last read the doc end-to-end and confirmed it matches the code.
- Drift older than 60 days → flag for re-review.
- A future CI check could grep for `Last reviewed:` dates and fail PRs that touch a documented file without bumping the sibling.
