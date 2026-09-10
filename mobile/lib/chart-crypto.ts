/**
 * Decrypts chart payloads encrypted by the FastAPI backend
 * (`backend/app/services/payload_crypto.py`), so a network-inspection proxy
 * pointed at the app sees binary ciphertext instead of plaintext chart
 * data. Mirrors `frontend/lib/chart-crypto.ts` byte-for-byte — see that
 * file's doc comment for the full wire-format rationale:
 *
 *   body bytes = nonce (12 bytes) || ciphertext_with_tag
 *
 * Uses `@noble/ciphers` (pure JS, no native module) instead of WebCrypto,
 * which React Native/Hermes does not implement.
 */

import { gcm } from "@noble/ciphers/aes.js";

const NONCE_LENGTH = 12;

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// React Native/Hermes has no global `atob`, so base64 is decoded by hand —
// same approach as `lib/jwt.ts`'s `base64UrlDecode`, but returning raw bytes
// instead of a string since this decodes a key, not JWT text.
function base64ToBytes(input: string): Uint8Array {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of input) {
    const value = BASE64_CHARS.indexOf(char);
    if (value === -1) continue; // skip "=" padding and any stray characters
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function getKeyBytes(): Uint8Array {
  const key = process.env.EXPO_PUBLIC_CHART_PAYLOAD_KEY;
  if (!key) {
    throw new Error(
      "EXPO_PUBLIC_CHART_PAYLOAD_KEY is not configured; cannot decrypt chart payload.",
    );
  }
  return base64ToBytes(key);
}

/**
 * Decrypts an AES-256-GCM chart payload.
 *
 * @param buf - The raw response body (`nonce || ciphertext_with_tag`).
 * @param kundliId - The AAD the backend bound the ciphertext to — must
 *   match the `kundli_id` used to encrypt it, or decryption fails.
 */
export async function decryptChartPayload<T>(
  buf: ArrayBuffer,
  kundliId: string,
): Promise<T> {
  const bytes = new Uint8Array(buf);
  const nonce = bytes.slice(0, NONCE_LENGTH);
  const ciphertext = bytes.slice(NONCE_LENGTH);
  const aad = new TextEncoder().encode(kundliId);

  const plaintext = gcm(getKeyBytes(), nonce, aad).decrypt(ciphertext);

  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}
