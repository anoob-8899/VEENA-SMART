import crypto from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import type { NextResponse } from "next/server";

export const GUEST_COOKIE_NAME = "veena_guest_token";
export const GUEST_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_BOOKING_CODES = 20;
const GUEST_ISSUER = "veena-driving-school";
const GUEST_AUDIENCE = "guest-portal";

export interface GuestSessionPayload {
  sid: string;
  purpose: "guest_bookings";
  phoneHash: string | null;
  bookingCodes: string[];
}

function getBaseSecret(): string {
  const dedicated = process.env.GUEST_SESSION_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  const authSecret = process.env.AUTH_SECRET?.trim();
  if (authSecret && authSecret.length >= 16) {
    return authSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "GUEST_SESSION_SECRET or AUTH_SECRET environment variable must be set (min 16 chars) in production."
    );
  }
  return "veena-dev-only-secret-change-in-production";
}

function deriveKey(domain: string): Uint8Array {
  const digest = crypto
    .createHmac("sha256", getBaseSecret())
    .update(domain)
    .digest();
  return new Uint8Array(digest);
}

function getGuestEncryptionKey(): Uint8Array {
  return deriveKey("veena:guest-session:a256gcm:v2");
}

function getGuestPhoneHmacKey(): Uint8Array {
  return deriveKey("veena:guest-phone-hmac:v2");
}

export function normalizePhoneTail(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function hashGuestPhoneTail(phoneTailOrPhone: string | null | undefined): string | null {
  const tail = normalizePhoneTail(phoneTailOrPhone);
  if (tail.length < 8) return null;
  return crypto
    .createHmac("sha256", getGuestPhoneHmacKey())
    .update(tail)
    .digest("base64url");
}

export function safeHashEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function phonesMatchConstantTime(
  storedPhone: string | null | undefined,
  submittedPhone: string | null | undefined
): boolean {
  const hashA = hashGuestPhoneTail(storedPhone);
  const hashB = hashGuestPhoneTail(submittedPhone);
  if (!hashA || !hashB) return false;
  return safeHashEqual(hashA, hashB);
}

export function getGuestCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_SESSION_TTL_SECONDS,
  };
}

function sanitizeBookingCodes(codes: unknown): string[] {
  if (!Array.isArray(codes)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of codes) {
    if (typeof item !== "string") continue;
    const normalized = item.trim().toUpperCase();
    if (!normalized || normalized.length > 40 || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= MAX_BOOKING_CODES) break;
  }
  return result;
}

export function mergeBookingCodes(existing: string[] | undefined, nextCodes: string[]): string[] {
  return sanitizeBookingCodes([...nextCodes, ...(existing ?? [])]);
}

/**
 * Merges newly verified booking codes into the guest session ONLY if the existing
 * session belongs to the same phone number (via opaque HMAC comparison).
 * Prevents cross-guest session mixing on shared devices.
 */
export function mergeSessionBookingsForPhone(
  existing: GuestSessionPayload | null,
  phone: string,
  nextCodes: string[]
): { phoneHash: string | null; bookingCodes: string[] } {
  const nextPhoneHash = hashGuestPhoneTail(phone);
  if (existing && nextPhoneHash && safeHashEqual(existing.phoneHash, nextPhoneHash)) {
    return {
      phoneHash: nextPhoneHash,
      bookingCodes: mergeBookingCodes(existing.bookingCodes, nextCodes),
    };
  }
  return {
    phoneHash: nextPhoneHash,
    bookingCodes: sanitizeBookingCodes(nextCodes),
  };
}

export async function createGuestSessionToken(payload: {
  phoneHash: string | null;
  bookingCodes: string[];
}): Promise<string> {
  const sid = crypto.randomBytes(16).toString("hex");
  const cleanCodes = sanitizeBookingCodes(payload.bookingCodes);

  return new EncryptJWT({
    sid,
    purpose: "guest_bookings",
    ph: payload.phoneHash,
    bids: cleanCodes,
  })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuer(GUEST_ISSUER)
    .setAudience(GUEST_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${GUEST_SESSION_TTL_SECONDS}s`)
    .encrypt(getGuestEncryptionKey());
}

export async function verifyGuestSessionToken(token: string): Promise<GuestSessionPayload | null> {
  try {
    const { payload } = await jwtDecrypt(token, getGuestEncryptionKey(), {
      issuer: GUEST_ISSUER,
      audience: GUEST_AUDIENCE,
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });

    if (payload.purpose !== "guest_bookings") {
      return null;
    }
    if (typeof payload.sid !== "string" || payload.sid.length < 16) {
      return null;
    }

    const bookingCodes = sanitizeBookingCodes(payload.bids);
    const phoneHash =
      typeof payload.ph === "string" && payload.ph.length >= 16 && payload.ph.length <= 128
        ? payload.ph
        : null;

    return {
      sid: payload.sid,
      purpose: "guest_bookings",
      phoneHash,
      bookingCodes,
    };
  } catch {
    return null;
  }
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      const raw = part.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

export async function readGuestSessionFromRequest(
  req: Request
): Promise<GuestSessionPayload | null> {
  const token = parseCookieValue(req.headers.get("cookie"), GUEST_COOKIE_NAME);
  if (!token) return null;
  return verifyGuestSessionToken(token);
}

export async function attachGuestSessionCookie(
  res: NextResponse,
  payload: { phoneHash: string | null; bookingCodes: string[] }
): Promise<NextResponse> {
  const token = await createGuestSessionToken(payload);
  res.cookies.set(GUEST_COOKIE_NAME, token, getGuestCookieOptions());
  return res;
}

export function clearGuestSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(GUEST_COOKIE_NAME, "", {
    ...getGuestCookieOptions(),
    maxAge: 0,
    expires: new Date(0),
  });
  return res;
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return null;
  const tail = digits.slice(-4);
  return `••••••${tail}`;
}
