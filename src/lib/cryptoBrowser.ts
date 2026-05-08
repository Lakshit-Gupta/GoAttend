/**
 * Browser-only crypto helpers — used by the admin "Generate Master Key" button.
 *
 * SECURITY: nothing in this file should ever touch the network.
 * The master key is generated in the browser, displayed once, and the user
 * pastes it into Lambda + Vercel env vars themselves. It must never be sent
 * to our server or persisted to the database.
 */

/**
 * Generate a fresh 32-byte encryption key (AES-256) and return base64-encoded.
 * Uses the Web Crypto API's CSPRNG.
 *
 * @returns base64-encoded 32 random bytes (44 characters with padding)
 */
export function generateMasterKeyBase64(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64FromBytes(bytes);
}

/**
 * Encode raw bytes as base64 (browser-safe, no Node Buffer).
 */
function base64FromBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Copy text to clipboard. Returns true on success, false otherwise.
 * Uses the modern Clipboard API; caller can show a fallback if it returns false.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
