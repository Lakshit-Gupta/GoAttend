# cryptoServer.ts

> **Path**: `src/lib/cryptoServer.ts`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Server-side AES-256-GCM envelope-encryption helpers. Direct port of `backend-go-v3/internal/crypto/{aesgcm,envelope}.go`. Both implementations MUST produce byte-identical ciphertext for the same plaintext + key + nonce — ciphertext written by either side decrypts on the other.

## Key exports / functions

- `encrypt(key, plaintext) string` — AES-256-GCM, fresh random 12-byte nonce. Returns `base64(nonce || ciphertext || tag)`.
- `decrypt(key, ciphertextB64) Buffer` — verifies auth tag; throws on tamper.
- `generateDEK() Buffer` — 32 fresh random bytes.
- `decodeKeyBase64(b64) Buffer` — decodes the env-var master key. Throws `InvalidKeyLengthError` on wrong size.
- `encryptForUser(masterKey, refreshToken, versioned=false) {encryptedDEK, encryptedToken}` — pairing entry. Generates fresh per-user DEK, wraps DEK with master key, encrypts RT with DEK.
- `decryptForUser(masterKey, encryptedDEK, encryptedToken) string` — unwraps DEK then decrypts RT. Accepts BOTH legacy (unprefixed) and v1 (version-byte-prefixed) `encryptedDEK` formats.
- `reEncryptRefreshToken(masterKey, encryptedDEK, newRefreshToken) string` — rotation helper. Reuses existing DEK; returns new `encryptedToken` only.
- `KEY_SIZE=32`, `NONCE_SIZE=12`, `TAG_SIZE=16`, `CURRENT_DEK_VERSION=0x01`, `MAX_RESERVED_DEK_VERSION=0x0f` — protocol constants. MUST stay in sync with Go.
- `InvalidKeyLengthError`, `CiphertextMalformedError`, `UnknownDEKVersionError` — typed throws.
- `prefixVersionByte(b64, version)` (internal) — stamps reserved-range version byte before the nonce when `versioned=true`.
- `decodeDEK(masterKey, encryptedDEK)` (internal) — attempt-ordered legacy → v1 fallback.

## Ciphertext layout

```
encrypt():       base64( nonce(12) || ciphertext || tag(16) )
encryptedDEK v1: base64( versionByte(1) || nonce(12) || ct || tag(16) )
```

## Envelope layers

```
[Master Key (env var)]      ← lives outside Postgres
      ↓ encrypts
[per-user DEK]              ← stored as User.encryptedDEK
      ↓ encrypts
[refresh token]             ← stored as User.msRefreshToken
```

## Depends on

- Internal: nothing local.
- External: Node.js `crypto` (`createCipheriv`, `createDecipheriv`, `randomBytes`).

## Gotchas

- **GO PARITY IS LOAD-BEARING.** Any change here MUST be mirrored in `backend-go-v3/internal/crypto/{aesgcm,envelope}.go`. Constants, layout, version-byte semantics — all must match. Round-trip both directions before merge.
- **`encryptForUser` defaults to `versioned=false`** (legacy unprefixed). Flip to `true` ONLY after `DEK_VERSIONING_ENABLED=true` is set on the Lambda env so both sides stamp + accept the prefix consistently.
- **Decoders accept BOTH formats unconditionally.** That's intentional — the prefix flip is one-way safe (existing legacy ciphertexts keep working). Don't tighten this.
- **AES-GCM auth-tag verification rules out cross-format false positives** — i.e. a legacy-format blob can't accidentally be interpreted as v1 + decrypt successfully. The `decodeDEK` attempt-order relies on this.
- **DEK does NOT rotate on token refresh.** `reEncryptRefreshToken` reuses the user's existing DEK; only the wrapped-RT layer changes. The DEK only rotates on full re-pair.
- **No version prefix on `encryptedToken`.** Only the master-keyed wrapping (`encryptedDEK`) needs to be addressable by master-key version.
- **`decrypt` masks the underlying GCM error** to avoid leaking tamper-distinguishing info. Don't add a more-specific error message that could be a side-channel.
- **Reserved range `0x01..0x0F`.** Bytes outside this range are always treated as a legacy nonce-leading ciphertext. Bumping the range requires Go-side coordination.

## Common reasons it gets edited

- Master-key rotation (new `CURRENT_DEK_VERSION`).
- Adding a new wrapping algorithm (new version byte, new branch in `decodeDEK`).
- Constant rename / shape tweak (must coordinate with Go).
- Adding an integrity-check helper for ops scripts.
