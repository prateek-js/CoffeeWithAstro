/**
 * Decrypts chart payloads encrypted by the FastAPI backend
 * (`backend/app/services/payload_crypto.py`) before they reach the browser,
 * so DevTools' Network tab shows binary ciphertext instead of plaintext
 * chart data.
 *
 * Wire format (must match the backend and the RN `@noble/ciphers`
 * implementation byte-for-byte):
 *
 *   body bytes = nonce (12 bytes) || ciphertext_with_tag
 *
 * WebCrypto's AES-GCM appends the 16-byte auth tag to the ciphertext by
 * default, matching the Python `cryptography` library's `AESGCM` — no
 * custom framing beyond splitting off the nonce is needed.
 */

const NONCE_LENGTH = 12;

function getKeyBytes(): Uint8Array<ArrayBuffer> {
  const key = process.env.NEXT_PUBLIC_CHART_PAYLOAD_KEY;
  if (!key) {
    throw new Error(
      "NEXT_PUBLIC_CHART_PAYLOAD_KEY is not configured; cannot decrypt chart payload.",
    );
  }
  const binary = atob(key);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    getKeyBytes(),
    "AES-GCM",
    false,
    ["decrypt"],
  );

  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: nonce,
      additionalData: new TextEncoder().encode(kundliId),
    },
    cryptoKey,
    ciphertext,
  );

  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}
