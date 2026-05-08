/**
 * Cross-language compatibility test for envelope encryption.
 *
 * Verifies that the TypeScript `cryptoServer.ts` and the Go
 * `internal/crypto/envelope.go` produce ciphertexts that decrypt on the
 * other side. If this passes, the byte layout (12-byte nonce ‖ ciphertext ‖
 * 16-byte tag, base64 standard alphabet) matches between the two.
 *
 * Two round-trips:
 *
 *   1. Encrypt-in-TS → decrypt-in-Go   (proves Go can read TS output)
 *   2. Encrypt-in-Go → decrypt-in-TS   (proves TS can read Go output)
 *
 * The Go side runs via `go run crypto_cross_helper.go` against the existing
 * backend crypto package. We point the helper at that package by writing a
 * temporary go.mod with a `replace` directive into a tmpdir, copying
 * crypto_cross_helper.go into it, and running `go run` from there.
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

async function main() {
  console.log("Setting up Go temp module...");
  const goDir = setupGoTmpDir();
  console.log("  →", goDir);

  try {
    // ── Round 1: encrypt in TS, decrypt in Go ────────────────────────────
    const masterKey = randomBytes(32);
    const masterKeyB64 = masterKey.toString("base64");
    const plaintext = "hello world from typescript";
    console.log("\nRound 1: TS encrypt → Go decrypt");
    const { encryptedDEK, encryptedToken } = encryptForUser(
      masterKey,
      plaintext,
    );
    console.log("  TS encryptedDEK   =", encryptedDEK.slice(0, 32) + "...");
    console.log("  TS encryptedToken =", encryptedToken.slice(0, 32) + "...");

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

    // ── Round 2: encrypt in Go, decrypt in TS ────────────────────────────
    const plaintext2 = "hello world from go";
    console.log("\nRound 2: Go encrypt → TS decrypt");
    const r2 = runGo(goDir, ["encrypt", masterKeyB64, plaintext2]);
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
    console.log(
      "  Go encryptedToken =",
      goOut.encryptedToken.slice(0, 32) + "...",
    );

    const tsPlain = decryptForUser(
      masterKey,
      goOut.encryptedDEK,
      goOut.encryptedToken,
    );
    console.log("  TS decoded =", JSON.stringify(tsPlain));
    assert(
      tsPlain === plaintext2,
      `Round 2 mismatch: expected ${JSON.stringify(plaintext2)}, got ${JSON.stringify(tsPlain)}`,
    );
    console.log("  ✓ Round 2 passed");

    // ── Round 3: TS internal round-trip (sanity) ─────────────────────────
    console.log("\nRound 3: TS encrypt → TS decrypt (internal sanity)");
    const tsEnc = encryptForUser(masterKey, "lorem ipsum");
    const tsDec = decryptForUser(
      masterKey,
      tsEnc.encryptedDEK,
      tsEnc.encryptedToken,
    );
    assert(tsDec === "lorem ipsum", "TS internal round-trip mismatch");
    console.log("  ✓ Round 3 passed");

    console.log("\nAll cross-language crypto tests passed.");
  } finally {
    rmSync(goDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
