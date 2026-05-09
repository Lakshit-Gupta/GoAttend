/**
 * Cross-language compatibility test for envelope encryption.
 *
 * Verifies that the TypeScript `cryptoServer.ts` and the Go
 * `internal/crypto/envelope.go` produce ciphertexts that decrypt on the
 * other side. If this passes, the byte layout (12-byte nonce ‖ ciphertext ‖
 * 16-byte tag, base64 standard alphabet) matches between the two — for BOTH
 * the legacy unprefixed format AND the v1 version-byte-prefixed format
 * shipped in #28.
 *
 * Round-trips covered:
 *
 *   1. TS encrypt (legacy) → Go decrypt
 *   2. Go encrypt (legacy) → TS decrypt
 *   3. TS encrypt (v1 versioned) → Go decrypt
 *   4. Go encrypt (v1 versioned) → TS decrypt
 *   5. TS internal round-trip sanity (legacy + versioned)
 *
 * The Go side runs via `go run crypto_cross_helper.go` against the existing
 * backend crypto package. We point the helper at that package by writing a
 * temporary go.mod into a tmpdir, vendoring the crypto sources under a
 * non-internal path, and running `go run` from there.
 *
 * Run via:
 *
 *     bun run scripts/test-cross-lang-crypto.ts
 */

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

import {
  decryptForUser,
  encryptForUser,
} from "../src/lib/cryptoServer";

const BACKEND_GO_V3_PATH = resolve(
  __dirname,
  "..",
  "..",
  "backend-go-v3",
);

/**
 * Build a self-contained Go module in a tmpdir that vendors the backend's
 * crypto package as a public package (renamed out of `internal/`). This
 * sidesteps Go's internal-package import restriction without modifying
 * the backend worktree. Stdlib-only — no external deps to resolve.
 */
function setupGoTmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "crypto-cross-"));

  const goMod = `module crypto_cross_test

go 1.23
`;
  writeFileSync(join(dir, "go.mod"), goMod);

  // Vendor the two crypto source files (aesgcm.go + envelope.go) under
  // a non-internal package path inside this temp module so we can import them.
  const cryptoDir = join(dir, "cryptopkg");
  const fs = require("node:fs") as typeof import("node:fs");
  fs.mkdirSync(cryptoDir, { recursive: true });

  for (const fname of ["aesgcm.go", "envelope.go"]) {
    const src = readFileSync(
      join(BACKEND_GO_V3_PATH, "internal", "crypto", fname),
      "utf8",
    );
    writeFileSync(join(cryptoDir, fname), src);
  }

  // Copy the helper, drop the build-ignore tag, rewrite the import path
  // away from the unreachable `internal/...` to our vendored alias.
  const srcHelper = resolve(__dirname, "crypto_cross_helper.go");
  const dstHelper = join(dir, "main.go");
  copyFileSync(srcHelper, dstHelper);

  let helperSrc = readFileSync(dstHelper, "utf8");
  helperSrc = helperSrc.replace(/^\/\/go:build ignore\n\n/, "");
  helperSrc = helperSrc.replace(
    /"attendance-automation-backend\/internal\/crypto"/,
    `"crypto_cross_test/cryptopkg"`,
  );
  writeFileSync(dstHelper, helperSrc);

  return dir;
}

function runGo(
  workDir: string,
  args: string[],
): { stdout: string; stderr: string; status: number | null } {
  const r = spawnSync("go", ["run", ".", ...args], {
    cwd: workDir,
    encoding: "utf8",
  });
  return { stdout: r.stdout ?? "", stderr: r.stderr ?? "", status: r.status };
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

/** Asserts that the first byte of base64-decoded `b64` equals `wantByte`. */
function assertFirstByte(b64: string, wantByte: number, label: string): void {
  const raw = Buffer.from(b64, "base64");
  assert(
    raw.length > 0,
    `${label}: ciphertext decoded to empty buffer`,
  );
  assert(
    raw[0] === wantByte,
    `${label}: expected first byte 0x${wantByte
      .toString(16)
      .padStart(2, "0")}, got 0x${raw[0].toString(16).padStart(2, "0")}`,
  );
}

async function main() {
  // CI on the frontend repo can't check out the backend repo (cross-repo,
  // both private, no PAT secret configured). When the sibling backend
  // sources aren't present, skip with a clear message rather than fail —
  // local devs always have both repos checked out side-by-side and can
  // still run this test manually.
  const fs = require("node:fs") as typeof import("node:fs");
  const aesgcmSrc = join(BACKEND_GO_V3_PATH, "internal", "crypto", "aesgcm.go");
  if (!fs.existsSync(aesgcmSrc)) {
    console.warn(
      `[skip] cross-language crypto test — backend sources not found at ${BACKEND_GO_V3_PATH}/internal/crypto.`,
    );
    console.warn(
      `[skip] run locally with the backend-go-v3 repo checked out as a sibling, OR add a PAT-authed checkout step in CI to enable this test.`,
    );
    process.exit(0);
  }

  console.log("Setting up Go temp module...");
  const goDir = setupGoTmpDir();
  console.log("  →", goDir);

  try {
    const masterKey = randomBytes(32);
    const masterKeyB64 = masterKey.toString("base64");

    // ── Round 1: TS encrypt (legacy) → Go decrypt ────────────────────────
    {
      const plaintext = "hello world from typescript (legacy)";
      console.log("\nRound 1: TS encrypt (legacy) → Go decrypt");
      const { encryptedDEK, encryptedToken } = encryptForUser(
        masterKey,
        plaintext,
      );
      console.log("  TS encryptedDEK   =", encryptedDEK.slice(0, 32) + "...");

      const r1 = runGo(goDir, [
        "decrypt",
        masterKeyB64,
        encryptedDEK,
        encryptedToken,
      ]);
      if (r1.status !== 0) {
        console.error("Go decrypt stderr:", r1.stderr);
        assert(false, `Go decrypt failed (status=${r1.status})`);
      }
      const goPlain = JSON.parse(r1.stdout).plaintext as string;
      console.log("  Go decoded =", JSON.stringify(goPlain));
      assert(
        goPlain === plaintext,
        `Round 1 mismatch: expected ${JSON.stringify(plaintext)}, got ${JSON.stringify(goPlain)}`,
      );
      console.log("  ✓ Round 1 passed");
    }

    // ── Round 2: Go encrypt (legacy) → TS decrypt ────────────────────────
    {
      const plaintext = "hello world from go (legacy)";
      console.log("\nRound 2: Go encrypt (legacy) → TS decrypt");
      const r2 = runGo(goDir, ["encrypt", masterKeyB64, plaintext]);
      if (r2.status !== 0) {
        console.error("Go encrypt stderr:", r2.stderr);
        assert(false, `Go encrypt failed (status=${r2.status})`);
      }
      const goOut = JSON.parse(r2.stdout) as {
        encryptedDEK: string;
        encryptedToken: string;
      };
      console.log(
        "  Go encryptedDEK   =",
        goOut.encryptedDEK.slice(0, 32) + "...",
      );

      const tsPlain = decryptForUser(
        masterKey,
        goOut.encryptedDEK,
        goOut.encryptedToken,
      );
      console.log("  TS decoded =", JSON.stringify(tsPlain));
      assert(
        tsPlain === plaintext,
        `Round 2 mismatch: expected ${JSON.stringify(plaintext)}, got ${JSON.stringify(tsPlain)}`,
      );
      console.log("  ✓ Round 2 passed");
    }

    // ── Round 3: TS encrypt (v1 versioned) → Go decrypt ──────────────────
    {
      const plaintext = "hello world from typescript (v1)";
      console.log("\nRound 3: TS encrypt (v1 versioned) → Go decrypt");
      const { encryptedDEK, encryptedToken } = encryptForUser(
        masterKey,
        plaintext,
        true,
      );
      console.log("  TS encryptedDEK   =", encryptedDEK.slice(0, 32) + "...");
      assertFirstByte(encryptedDEK, 0x01, "Round 3 TS-encrypted DEK");

      const r3 = runGo(goDir, [
        "decrypt",
        masterKeyB64,
        encryptedDEK,
        encryptedToken,
      ]);
      if (r3.status !== 0) {
        console.error("Go decrypt stderr:", r3.stderr);
        assert(false, `Go decrypt (versioned) failed (status=${r3.status})`);
      }
      const goPlain = JSON.parse(r3.stdout).plaintext as string;
      console.log("  Go decoded =", JSON.stringify(goPlain));
      assert(
        goPlain === plaintext,
        `Round 3 mismatch: expected ${JSON.stringify(plaintext)}, got ${JSON.stringify(goPlain)}`,
      );
      console.log("  ✓ Round 3 passed");
    }

    // ── Round 4: Go encrypt (v1 versioned) → TS decrypt ──────────────────
    {
      const plaintext = "hello world from go (v1)";
      console.log("\nRound 4: Go encrypt (v1 versioned) → TS decrypt");
      const r4 = runGo(goDir, ["encrypt-versioned", masterKeyB64, plaintext]);
      if (r4.status !== 0) {
        console.error("Go encrypt-versioned stderr:", r4.stderr);
        assert(false, `Go encrypt-versioned failed (status=${r4.status})`);
      }
      const goOut = JSON.parse(r4.stdout) as {
        encryptedDEK: string;
        encryptedToken: string;
      };
      console.log(
        "  Go encryptedDEK   =",
        goOut.encryptedDEK.slice(0, 32) + "...",
      );
      assertFirstByte(goOut.encryptedDEK, 0x01, "Round 4 Go-encrypted DEK");

      const tsPlain = decryptForUser(
        masterKey,
        goOut.encryptedDEK,
        goOut.encryptedToken,
      );
      console.log("  TS decoded =", JSON.stringify(tsPlain));
      assert(
        tsPlain === plaintext,
        `Round 4 mismatch: expected ${JSON.stringify(plaintext)}, got ${JSON.stringify(tsPlain)}`,
      );
      console.log("  ✓ Round 4 passed");
    }

    // ── Round 5: TS internal round-trips (sanity) ────────────────────────
    {
      console.log("\nRound 5: TS internal round-trips (legacy + versioned)");
      const tsLegacy = encryptForUser(masterKey, "lorem ipsum legacy");
      const tsLegacyDec = decryptForUser(
        masterKey,
        tsLegacy.encryptedDEK,
        tsLegacy.encryptedToken,
      );
      assert(tsLegacyDec === "lorem ipsum legacy", "TS legacy round-trip mismatch");

      const tsV1 = encryptForUser(masterKey, "lorem ipsum v1", true);
      assertFirstByte(tsV1.encryptedDEK, 0x01, "Round 5 TS-encrypted DEK (v1)");
      const tsV1Dec = decryptForUser(
        masterKey,
        tsV1.encryptedDEK,
        tsV1.encryptedToken,
      );
      assert(tsV1Dec === "lorem ipsum v1", "TS v1 round-trip mismatch");
      console.log("  ✓ Round 5 passed");
    }

    console.log("\nAll cross-language crypto tests passed (legacy + v1 versioned).");
  } finally {
    rmSync(goDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
