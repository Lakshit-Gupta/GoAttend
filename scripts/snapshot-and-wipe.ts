/**
 * Hard reset script — snapshot every working table to a timestamped legacy
 * copy, then TRUNCATE the originals.
 *
 * Run:
 *   bunx tsx scripts/snapshot-and-wipe.ts        # dry run (prints counts only)
 *   bunx tsx scripts/snapshot-and-wipe.ts --go   # actually do it
 *
 * Requires DATABASE_URL_UNPOOLED in env (DDL via pgbouncer transaction mode is
 * fragile; this script uses Prisma which uses the configured URL — set
 * DATABASE_URL=$DATABASE_URL_UNPOOLED in front of the call if needed).
 */
import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();
const ARM = process.argv.includes("--go");

const TABLES = ["User", "Notification", "AttendanceLog", "UserPeriod"] as const;

function suffix(): string {
  // YYYYMMDD_HHMM in UTC — short, sortable, unique enough for one snapshot/day.
  const d = new Date();
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}_${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

async function counts(label: string) {
  console.log(`\n=== ${label} ===`);
  for (const t of TABLES) {
    const r = await prisma.$queryRawUnsafe<Array<{ c: bigint }>>(
      `SELECT COUNT(*)::bigint AS c FROM "${t}"`,
    );
    console.log(`  ${t.padEnd(16)} ${r[0].c.toString()} rows`);
  }
}

async function main() {
  await counts("BEFORE");

  if (!ARM) {
    console.log("\n[dry run] re-run with --go to actually snapshot + truncate.");
    return;
  }

  const sfx = suffix();
  console.log(`\n[live] snapshot suffix: _legacy_${sfx}`);

  // 1. Snapshot each table. CREATE TABLE AS copies data + column types but
  //    NOT indexes / constraints — that's fine for archival.
  for (const t of TABLES) {
    const snap = `${t}_legacy_${sfx}`;
    console.log(`  snapshotting "${t}" → "${snap}" …`);
    await prisma.$executeRawUnsafe(
      `CREATE TABLE "${snap}" AS TABLE "${t}"`,
    );
    const r = await prisma.$queryRawUnsafe<Array<{ c: bigint }>>(
      `SELECT COUNT(*)::bigint AS c FROM "${snap}"`,
    );
    console.log(`    ✓ ${r[0].c.toString()} rows preserved`);
  }

  // 2. TRUNCATE all working tables in one statement (atomic on the
  //    transaction; no FK constraints in this schema so no CASCADE needed,
  //    but we include CASCADE defensively in case future migrations add FKs).
  console.log(`\n  truncating working tables …`);
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`,
  );

  await counts("AFTER");
  console.log("\n✅ wipe complete. Legacy snapshots preserved.");
}

main()
  .catch((e) => {
    console.error("\n❌ failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
