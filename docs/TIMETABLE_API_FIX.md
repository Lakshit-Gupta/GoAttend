# Timetable API Fix - Knowledge Transfer

## Problem Summary
The timetable API (`/api/Timetable/get`) was failing because we were sending too much data in the request body. This was causing the automated notification system to fail when fetching student schedules.

## Root Cause
**OLD CODE** was spreading the entire `userObject` (50+ fields) into the API request:
```typescript
// ❌ WRONG - Sends 50+ fields including _id, StFl, CrAt, FNa, LNa, etc.
const response = await axios.post(TIMETABLE_URL, {
  ...(user.userObject as object),  // Spreads ALL fields
  start: "2026-01-22",
  // ...
});
```

**API EXPECTS** only 11 specific fields in this exact format:
```json
{
  "PrID": "6664712a86b084b1cb33e4b2",
  "CrID": "666473aae88943d812522d92",
  "AcYr": "669291a9e22fa158b82ea968",
  "DeptID": "666471d086b084b1cb33e4dc",
  "SemID": "66740833560d2c34030e0758",
  "start": "2026-01-22",
  "end": "2026-01-22",
  "usrTime": "22-01-2026, 11:45 AM",
  "schdlTyp": "slctdSchdl",
  "isShowCancelledPeriod": true,
  "isFromTt": true
}
```

## Solution
Extract **only the 5 required IDs** from `userObject` at runtime:

```typescript
// ✅ CORRECT - Extract only what's needed
const timetableBody = {
  PrID: (user.userObject as any).PrID,      // Program ID
  CrID: (user.userObject as any).CrID,      // Course ID
  AcYr: (user.userObject as any).AcYr,      // Academic Year
  DeptID: (user.userObject as any).DeptID,  // Department ID
  SemID: (user.userObject as any).SemID,    // Semester ID
  start: dateStr,                            // "2026-01-22"
  end: dateStr,                              // "2026-01-22"
  usrTime: timeStr,                          // "22-01-2026, 11:45 AM"
  schdlTyp: "slctdSchdl",
  isShowCancelledPeriod: true,
  isFromTt: true
};
```

## Impact on System
This fix enables the automated notification system to work correctly:
- **Cron Job** (`src/cron/notificationCron.ts`) runs every 3 seconds in production
- **Notification Handler** (`src/lib/handleSendNotifications.ts`) fetches timetables
- **Multi-channel Delivery** sends notifications via Email, Telegram, and AWS SNS
- **Student Schedules** are retrieved and checked for upcoming classes

## Files Modified
- **`src/lib/handleSendNotifications.ts`** (lines 68-97)
  - Changed from spreading `userObject` to extracting only 5 IDs
  - Fixed time format from `en-US` to `en-GB` (DD-MM-YYYY instead of MM-DD-YYYY)
  - Integrated with Email, Telegram, and SNS notification systems

## Data Flow
```
Login → userData (stored in DB)
  ↓
Fetch Student Data → userObject (stored in DB)
  ↓
Extract at Runtime:
  - PrID, CrID, DeptID (never change)
  - AcYr (changes yearly)
  - SemID (changes per semester)
  ↓
Send to Timetable API ✅
  ↓
Receive Schedule Data
  ↓
Parse & Send Notifications
  ↓
Deliver via Email / Telegram / SMS
```

## Why We Don't Store IDs Separately
- IDs already exist in `userObject` JSON field
- Extracting at runtime keeps DB schema simple
- No data duplication
- Automatic updates when `userObject` is refreshed

## Testing
Run comparison scripts to see the difference:
```bash
npx tsx scripts/compare-approaches.ts        # Side-by-side comparison
npx tsx scripts/test-timetable-OLD-WRONG.ts  # Old wrong approach
npx tsx scripts/test-timetable-NEW-CORRECT.ts # New correct approach
```

## Results
| Metric | Before | After |
|--------|--------|-------|
| Fields sent | 29 | 11 |
| Request size | 782 bytes | 316 bytes |
| Unnecessary data | 18 fields | 0 fields |
| API success rate | ❌ Failing | ✅ Working |
| Notification system | ❌ Broken | ✅ Operational |

## Important Notes
1. **Method is POST** (not GET) - Already correct in original code
2. **Date format**: `"YYYY-MM-DD"` (e.g., "2026-01-22")
3. **Time format**: `"DD-MM-YYYY, HH:MM AM/PM"` (e.g., "22-01-2026, 11:45 AM")
4. **Cookie authentication** required in request headers
5. **userObject refresh**: Run `/api/studentprog/getStudProg` to update when semester/year changes
6. **Error handling**: Function includes try-catch with fallback mechanisms
7. **Cron integration**: This API is called automatically every 3 seconds by notification cron

## Quick Reference
```typescript
// Where the data comes from:
userObject = {
  PrID: "...",    // From /api/studentprog/getStudProg
  CrID: "...",    // From /api/studentprog/getStudProg
  AcYr: "...",    // From /api/studentprog/getStudProg (changes yearly)
  DeptID: "...",  // From /api/studentprog/getStudProg
  SemID: "...",   // From /api/studentprog/getStudProg (changes per semester)
  // ...50+ other fields we DON'T need for timetable API
}

// What we send to timetable API:
timetableRequest = {
  PrID, CrID, AcYr, DeptID, SemID,  // ← Extract these 5
  start, end, usrTime,               // ← Generate these
  schdlTyp, isShowCancelledPeriod, isFromTt // ← Static values
}
```

## Verification
To verify the fix works:
1. Log into the app
2. Enable notifications for your account
3. Check Vercel logs for cron execution
4. Monitor browser DevTools → Network tab (if manually testing)
5. Look for POST to `/api/Timetable/get`
6. Verify request body has only 11 fields (not 29)
7. Verify response status is 200 with Periods array
8. Confirm notifications are being sent (Email/Telegram/SMS)

## Related Files
- `src/lib/handleSendNotifications.ts` - Uses this API to fetch timetables
- `src/cron/notificationCron.ts` - Triggers notification handler every 3 seconds
- `prisma/schema.prisma` - User model stores userObject with required IDs
- `src/app/api/user/route.ts` - Fetches and updates userObject from CAMU

---
**Date Fixed**: January 22, 2026  
**Last Updated**: February 9, 2026  
**Status**: ✅ Operational  
**Impact**: Timetable API calls now work correctly, notification system fully functional  
**Breaking Changes**: None (backwards compatible)
