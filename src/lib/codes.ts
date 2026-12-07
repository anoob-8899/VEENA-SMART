import crypto from "crypto";

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generateShortCode(prefix: string): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

/**
 * Generates an unpredictable, non-sequential booking code with 48 bits of CSPRNG entropy
 * encoded into 10 Crockford Base32 characters (e.g., BK-2026-K7M9P2X4Q8).
 */
export function generateSecureBookingCode(prefix: string): string {
  const bytes = crypto.randomBytes(6);
  let value = BigInt(0);
  for (const byte of bytes) {
    value = (value << BigInt(8)) | BigInt(byte);
  }
  let encoded = "";
  for (let i = 0; i < 10; i++) {
    const idx = Number(value & BigInt(31));
    encoded = CROCKFORD_ALPHABET[idx] + encoded;
    value >>= BigInt(5);
  }
  return `${prefix}-${encoded}`;
}
