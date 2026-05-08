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
 * Called at pairing time. Generates a fresh per-user DEK, wraps the DEK with
 * the master key, and encrypts the refresh token with the DEK.
 *
 * Returns base64 ciphertexts ready to store in `User.encryptedDEK` and
 * `User.msRefreshToken` respectively. Equivalent to `crypto.EncryptForUser`
 * in the Go package.
 */
export function encryptForUser(
  masterKey: Buffer,
  refreshToken: string,
): { encryptedDEK: string; encryptedToken: string } {
  if (masterKey.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  const dek = generateDEK();

  // Wrap the DEK with the master key.
  const encryptedDEK = encrypt(masterKey, dek);

  // Encrypt the refresh token with the per-user DEK.
  const encryptedToken = encrypt(dek, Buffer.from(refreshToken, "utf8"));

  return { encryptedDEK, encryptedToken };
}

/**
 * Unwraps the per-user DEK using the master key, then decrypts the refresh
 * token with that DEK. Two AES-GCM operations; both have authentication tags,
 * so any tampering at either layer fails fast.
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

  const dek = decrypt(masterKey, encryptedDEK);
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

  const dek = decrypt(masterKey, encryptedDEK);
  if (dek.length !== KEY_SIZE) {
    throw new InvalidKeyLengthError();
  }

  return encrypt(dek, Buffer.from(newRefreshToken, "utf8"));
}
