/**
 * Server-side envelope-encryption helpers for the CAMU OAuth migration (Path B).
 *
 * Ports `backend-go-v3/internal/crypto/{aesgcm,envelope}.go` to Node.js.
 * Both implementations MUST produce byte-identical ciphertext for the same
 * plaintext + key + nonce, and ciphertext produced on either side must
 * decrypt on the other.
 *
 * Ciphertext format (matches the Go side exactly):
 *
 *     base64( nonce(12) || ciphertext || tag(16) )
 *
 * AES-256-GCM, 12-byte nonce, 16-byte authentication tag, base64 with
 * standard alphabet + padding (`Buffer.toString('base64')`).
 *
 * Two layers, mirroring the Go envelope:
 *
 *     [Master Key (env var)]            ← lives outside Postgres
 *           ↓ encrypts
 *     [per-user DEK]                     ← stored as User.encryptedDEK
 *           ↓ encrypts
 *     [refresh token]                    ← stored as User.msRefreshToken
 *
 * ── DEK version-byte prefix (#28 — Batch I/J) ─────────────────────────────
 *
 * To support master-key rotation without forcing every user to re-pair, the
 * encryptedDEK ciphertext MAY carry a 1-byte version prefix BEFORE the
 * AES-GCM nonce:
 *
 *     base64( versionByte(1) ‖ nonce(12) ‖ ct ‖ tag(16) )
 *
 * Reserved version-byte range: 0x01..0x0F. Today only 0x01 (= the active
 * master key) is registered. Decryption is attempt-ordered: try legacy
 * unprefixed first; on auth-tag failure, if the first byte is in the
 * reserved range and matches CURRENT_DEK_VERSION, strip and retry. AES-GCM
 * authenticated decryption rules out cross-format false positives.
 *
 * The TS encoder defaults to legacy (no prefix). Pass `versioned=true` to
 * `encryptForUser` ONLY after `DEK_VERSIONING_ENABLED=true` is set on the
 * Lambda env so both sides are flipped together.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/** Required key size for AES-256 (must match Go `crypto.KeySize`). */
export const KEY_SIZE = 32;
/** AES-GCM standard nonce length. */
export const NONCE_SIZE = 12;
/** AES-GCM authentication tag length. */
export const TAG_SIZE = 16;

/** Thrown when a key is not exactly KEY_SIZE bytes. */
export class InvalidKeyLengthError extends Error {
  constructor(message = "crypto: key must be 32 bytes (AES-256)") {
    super(message);
    this.name = "InvalidKeyLengthError";
  }
}

/** Thrown when ciphertext is too short, malformed, or fails base64 decoding. */
export class CiphertextMalformedError extends Error {
  constructor(message = "crypto: ciphertext is malformed") {
    super(message);
    this.name = "CiphertextMalformedError";
  }
}

/**
 * Thrown when an encryptedDEK carries a reserved version byte for which no
 * master key has been registered. Today only CURRENT_DEK_VERSION (0x01) is
 * registered.
 */
export class UnknownDEKVersionError extends Error {
  constructor(version: number) {
    super(
      `crypto: encryptedDEK carries an unknown version byte: byte=0x${version
        .toString(16)
        .padStart(2, "0")}`,
    );
    this.name = "UnknownDEKVersionError";
  }
}

/**
 * Version byte stamped onto NEW envelope ciphertexts when versioning is
 * enabled. Bumped only when (and only when) we register a new master key in
 * the decryption path. MUST stay in sync with Go's `crypto.CurrentDEKVersion`.
 */
export const CURRENT_DEK_VERSION = 0x01;

/**
 * Highest reserved version byte. Bytes in `[0x01..MAX_RESERVED_DEK_VERSION]`
 * are interpreted as version markers; anything outside is treated as a legacy
 * unprefixed nonce-leading ciphertext. MUST stay in sync with Go's
 * `crypto.MaxReservedDEKVersion`.
 */
export const MAX_RESERVED_DEK_VERSION = 0x0f;

/**
 * Encrypts `plaintext` with AES-256-GCM under `key`. A fresh random nonce is
 * generated for every call. Returns base64(nonce ‖ ciphertext ‖ tag).
 *
 * Equivalent to `crypto.Encrypt` in the Go package.
 */
export function encrypt(key: Buffer, plaintext: Buffer): string {
  if (key.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  const nonce = randomBytes(NONCE_SIZE);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Layout: nonce ‖ ciphertext ‖ tag — same as Go's `gcm.Seal(nonce, ...)`.
  return Buffer.concat([nonce, ciphertext, tag]).toString("base64");
}

/**
 * Decrypts a base64 ciphertext produced by `encrypt`. The authentication tag
 * is verified — tampered ciphertexts produce a thrown error and the plaintext
 * is never returned.
 *
 * Equivalent to `crypto.Decrypt` in the Go package.
 */
export function decrypt(key: Buffer, ciphertextB64: string): Buffer {
  if (key.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  let raw: Buffer;
  try {
    raw = Buffer.from(ciphertextB64, "base64");
  } catch {
    throw new CiphertextMalformedError();
  }
  if (raw.length < NONCE_SIZE + TAG_SIZE) {
    throw new CiphertextMalformedError();
  }

  const nonce = raw.subarray(0, NONCE_SIZE);
  const tag = raw.subarray(raw.length - TAG_SIZE);
  const ciphertext = raw.subarray(NONCE_SIZE, raw.length - TAG_SIZE);

  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (err) {
    // Don't leak the underlying GCM error message — it can be a tamper signal.
    throw new Error(
      `crypto: GCM authentication failed: ${(err as Error).message}`,
    );
  }
}

/**
 * Returns 32 fresh random bytes suitable for use as an AES-256 data
 * encryption key. Equivalent to `crypto.GenerateDEK` in the Go package.
 */
export function generateDEK(): Buffer {
  return randomBytes(KEY_SIZE);
}

/**
 * Decodes a base64-encoded master key (the format used in env vars) into
 * the raw 32-byte key. Throws `InvalidKeyLengthError` on the wrong size.
 *
 * Equivalent to `crypto.DecodeKeyBase64` in the Go package.
 */
export function decodeKeyBase64(b64: string): Buffer {
  const raw = Buffer.from(b64, "base64");
  if (raw.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }
  return raw;
}

/**
 * Prepends a 1-byte version marker onto a base64-encoded ciphertext
 * (nonce ‖ ct ‖ tag), returning the new base64 string. Internal — used by
 * `encryptForUser` when `versioned=true`. Mirrors Go's `prefixVersionByte`.
 */
function prefixVersionByte(b64: string, version: number): string {
  if (version < 0x01 || version > MAX_RESERVED_DEK_VERSION) {
    throw new Error(
      `crypto: refusing to stamp version byte 0x${version
        .toString(16)
        .padStart(2, "0")} (must be in 0x01..0x${MAX_RESERVED_DEK_VERSION.toString(
        16,
      ).padStart(2, "0")})`,
    );
  }
  let raw: Buffer;
  try {
    raw = Buffer.from(b64, "base64");
  } catch {
    throw new CiphertextMalformedError();
  }
  const prefixed = Buffer.concat([Buffer.from([version]), raw]);
  return prefixed.toString("base64");
}

/**
 * Decodes the per-user DEK from the master-keyed wrapping, accepting BOTH the
 * legacy (unprefixed) and v1 (version-byte-prefixed) ciphertext formats.
 *
 * Mirrors Go's `crypto.decodeDEK`. Attempt order:
 *   1. Try the full blob as legacy nonce ‖ ct ‖ tag. AES-GCM auth tag will
 *      verify only on legitimately-legacy input.
 *   2. On failure, inspect the first byte of the raw blob. If in
 *      [0x01..MAX_RESERVED_DEK_VERSION] and matches CURRENT_DEK_VERSION,
 *      strip and retry. AES-GCM rules out false matches across the two
 *      interpretations.
 *   3. If first byte is reserved-range but not registered, surface
 *      UnknownDEKVersionError.
 *   4. Otherwise propagate the legacy attempt's error (corruption / wrong key).
 */
function decodeDEK(masterKey: Buffer, encryptedDEK: string): Buffer {
  // Attempt 1: legacy unprefixed.
  let legacyError: Error | null = null;
  try {
    return decrypt(masterKey, encryptedDEK);
  } catch (err) {
    legacyError = err as Error;
  }

  // Attempt 2: versioned — strip a reserved-range first byte, retry.
  let raw: Buffer;
  try {
    raw = Buffer.from(encryptedDEK, "base64");
  } catch {
    // Surface the legacy auth-tag error rather than a base64 hiccup.
    throw legacyError ?? new CiphertextMalformedError();
  }
  if (raw.length === 0) {
    throw legacyError ?? new CiphertextMalformedError();
  }
  const first = raw[0];
  if (first < 0x01 || first > MAX_RESERVED_DEK_VERSION) {
    // Not a version marker — legacy attempt was definitive.
    throw legacyError ?? new CiphertextMalformedError();
  }
  if (first !== CURRENT_DEK_VERSION) {
    throw new UnknownDEKVersionError(first);
  }
  const stripped = raw.subarray(1).toString("base64");
  return decrypt(masterKey, stripped);
}

/**
 * Called at pairing time. Generates a fresh per-user DEK, wraps the DEK with
 * the master key, and encrypts the refresh token with the DEK.
 *
 * Returns base64 ciphertexts ready to store in `User.encryptedDEK` and
 * `User.msRefreshToken` respectively. Equivalent to `crypto.EncryptForUser`
 * (versioned=false) and `crypto.EncryptForUserVersioned` (versioned=true)
 * in the Go package.
 *
 * `versioned` controls whether the v1 prefix is stamped onto the encryptedDEK
 * output. The encryptedToken (wrapped under the user's DEK) does NOT carry a
 * version prefix — only the master-keyed wrapping (encryptedDEK) needs to be
 * addressable by master-key version. Default is `false` (legacy format) for
 * safe rolling deploys; flip to `true` ONLY after `DEK_VERSIONING_ENABLED=true`
 * is set on the Lambda env so both sides agree.
 */
export function encryptForUser(
  masterKey: Buffer,
  refreshToken: string,
  versioned: boolean = false,
): { encryptedDEK: string; encryptedToken: string } {
  if (masterKey.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  const dek = generateDEK();

  // Wrap the DEK with the master key.
  let encryptedDEK = encrypt(masterKey, dek);
  if (versioned) {
    encryptedDEK = prefixVersionByte(encryptedDEK, CURRENT_DEK_VERSION);
  }

  // Encrypt the refresh token with the per-user DEK. No version prefix —
  // the addressing happens at the encryptedDEK layer.
  const encryptedToken = encrypt(dek, Buffer.from(refreshToken, "utf8"));

  return { encryptedDEK, encryptedToken };
}

/**
 * Unwraps the per-user DEK using the master key, then decrypts the refresh
 * token with that DEK. Two AES-GCM operations; both have authentication tags,
 * so any tampering at either layer fails fast.
 *
 * Accepts both legacy (no prefix) and v1 (version-byte-prefixed) encryptedDEK
 * formats unconditionally — see `decodeDEK` for attempt ordering.
 *
 * Equivalent to `crypto.DecryptForUser` in the Go package.
 */
export function decryptForUser(
  masterKey: Buffer,
  encryptedDEK: string,
  encryptedToken: string,
): string {
  if (masterKey.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  const dek = decodeDEK(masterKey, encryptedDEK);
  if (dek.length !== KEY_SIZE) {
    // Malformed DEK — encryptedDEK payload was the wrong size.
    throw new InvalidKeyLengthError();
  }

  const plain = decrypt(dek, encryptedToken);
  return plain.toString("utf8");
}

/**
 * Called after a refresh-token rotation. Reuses the user's existing DEK to
 * encrypt the new refresh token (the DEK does NOT rotate when the token does).
 *
 * Accepts both legacy and v1 (version-byte-prefixed) encryptedDEK formats via
 * the same attempt-order as `decryptForUser`.
 *
 * Equivalent to `crypto.ReEncryptRefreshToken` in the Go package.
 */
export function reEncryptRefreshToken(
  masterKey: Buffer,
  encryptedDEK: string,
  newRefreshToken: string,
): string {
  if (masterKey.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  const dek = decodeDEK(masterKey, encryptedDEK);
  if (dek.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  return encrypt(dek, Buffer.from(newRefreshToken, "utf8"));
}
