# Planned Changes

## Issue 1: Prisma Studio Errors ✅ COMPLETED

### Problem
Prisma Studio throwing errors when changing properties. Current version is 6.19.0 with custom output path.

### Changes
- [x] Update Prisma to latest version (`prisma` and `@prisma/client`) → Updated to 6.19.2
- [x] Run `npx prisma generate` and `npx prisma db push` after update
- [x] Test Prisma Studio functionality → Working on http://localhost:5555

---

## Issue 2: Camera Selection ✅ COMPLETED

### Problem
Users can only use rear camera. Hardcoded `facingMode: "environment"` in QrScanButton.tsx.

### Changes
- [x] Add `navigator.mediaDevices.enumerateDevices()` to list available cameras
- [x] Add state for available cameras list and selected camera
- [x] Add dropdown/select UI for camera selection
- [x] Replace hardcoded `facingMode` with `deviceId: { exact: selectedDeviceId }`
- [x] Persist camera preference in localStorage

---

## Issue 3: 5-Second QR Validity (Critical) ✅ COMPLETED

### Problem
QR codes expire in 5 seconds. Current flow (Auth → DB Query → External API for each user) takes too long.

### Solution Overview
Use Vercel's `waitUntil()` to respond immediately, process in background, and poll for status.

### Database Changes
- [x] Add `AttendanceLog` model in schema.prisma:
  ```prisma
  model AttendanceLog {
    id        String   @id @default(cuid())
    batchId   String   
    userId    String
    userName  String
    stuID     String
    status    String   @default("pending") // pending, success, failed, already_marked
    error     String?
    createdAt DateTime @default(now())
    
    @@index([batchId])
  }
  ```

### API Changes

#### Modify `/api/mark-attendance/route.ts`
- [x] Generate unique `batchId` for each scan
- [x] Use `waitUntil()` to process attendance in background
- [x] Return `batchId` immediately (within milliseconds)
- [x] Create `AttendanceLog` entries with "pending" status upfront
- [x] Update each log entry as processing completes

#### New `/api/attendance-status/[batchId]/route.ts`
- [x] Create new API route for status polling
- [x] Return all `AttendanceLog` entries for given `batchId`
- [x] Include summary: total, success, failed, pending counts

### Frontend Changes (QrScanButton.tsx)
- [x] After scan, receive `batchId` immediately
- [x] Start polling `/api/attendance-status/[batchId]` every 1 second
- [x] Display real-time status list:
  - ⏳ Processing: User Name
  - ✅ Marked: User Name  
  - ❌ Failed: User Name (error message)
  - ⚠️ Already Marked: User Name
- [x] Stop polling when all users are processed (no "pending" remaining)
- [x] Camera selection with dropdown and localStorage persistence

---

## Implementation Status: ✅ ALL COMPLETE

1. ✅ **Prisma Update** - Updated to 6.19.2, Studio working
2. ✅ **Database Schema** - AttendanceLog model added and pushed to DB
3. ✅ **Backend APIs** - mark-attendance modified with waitUntil(), status endpoint created
4. ✅ **Frontend** - Camera selection + status polling UI implemented
5. ✅ **Build** - Successful build with no errors

---

## Files Modified

| File | Status |
|------|--------|
| `package.json` | ✅ Updated Prisma to 6.19.2, added @vercel/functions |
| `prisma/schema.prisma` | ✅ Added AttendanceLog model |
| `src/app/api/mark-attendance/route.ts` | ✅ Added waitUntil(), batchId, status tracking |
| `src/app/api/attendance-status/[batchId]/route.ts` | ✅ New file - status polling endpoint |
| `src/components/QrScanButton.tsx` | ✅ Camera selection + status polling UI |
| `src/lib/markAttendanceForUser.ts` | ✅ Now returns "already_marked" status |

---

## Testing

- Dev server running at: http://localhost:3000
- Prisma Studio running at: http://localhost:5555

### NOT PUSHED TO GIT
All changes are local only. CI/CD will NOT be triggered until you manually push.
