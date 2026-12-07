/**
 * Veena Driving School — Zero-Mutation Security, Timezone, Reservation Lifecycle,
 * CSRF, Session & Read-Only API Verification Suite.
 *
 * Safe to run against production-connected local instances: performs ZERO
 * database inserts, updates, or deletes.
 *
 * Usage:
 *   npx tsx scripts/verify-guest-hardening.ts --unit-only
 *   npx tsx scripts/verify-guest-hardening.ts --baseUrl=http://localhost:3000
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { EncryptJWT, SignJWT } from "jose";
import {
  createGuestSessionToken,
  hashGuestPhoneTail,
  mergeSessionBookingsForPhone,
  phonesMatchConstantTime,
  verifyGuestSessionToken,
} from "../src/lib/guest-session";
import { generateSecureBookingCode } from "../src/lib/codes";
import { verifySameOrigin } from "../src/lib/csrf";
import {
  addIstCalendarDays,
  getIstDateKey,
  getIstDayBounds,
  getIstNowMinutes,
  isValidCalendarDateKey,
  isValidMonthKey,
  isValidTimeHHMM,
  parseIstDate,
  timeToMinutes,
} from "../src/lib/timezone";
import {
  getAuthoritativePracticeFee,
  getMaxGuestBookingDateKey,
  isStandardSlot,
  isWithinGuestBookingWindow,
  parseGuestHoldMinutes,
  STANDARD_SLOTS,
} from "../src/lib/guest-schedule";
import {
  computeReservationLifecycle,
  EXPIRED_RESERVATION_REASON,
} from "../src/lib/guest-reservations";

interface CheckResult {
  name: string;
  category: string;
  passed: boolean;
  detail?: string;
}

const results: CheckResult[] = [];

async function runCheck(category: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ category, name, passed: true });
  } catch (err) {
    results.push({
      category,
      name,
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function runUnitChecks() {
  // 1. Guest Session JWE Security & Privacy
  await runCheck("Guest Session", "JWE encrypts payload with zero plaintext PII", async () => {
    const phone = "9876543210";
    const phoneHash = hashGuestPhoneTail(phone);
    assert.ok(phoneHash && phoneHash.length >= 16);

    const token = await createGuestSessionToken({
      phoneHash,
      bookingCodes: ["BK-2026-ABCDEF1234"],
    });

    // JWE has 5 dot-separated segments (compact JWE), unlike 3-part plaintext JWT
    assert.equal(token.split(".").length, 5, "Token must be a 5-part JWE");
    assert.equal(token.includes("9876543210"), false, "Raw phone must not appear in token");
    assert.equal(token.includes("BK-2026-ABCDEF1234"), false, "Booking code must be encrypted");

    const verified = await verifyGuestSessionToken(token);
    assert.ok(verified);
    assert.equal(verified.purpose, "guest_bookings");
    assert.equal(verified.phoneHash, phoneHash);
    assert.deepEqual(verified.bookingCodes, ["BK-2026-ABCDEF1234"]);
  });

  await runCheck("Guest Session", "Rejects tampered JWE and legacy HS256 JWTs", async () => {
    const phoneHash = hashGuestPhoneTail("9876543210");
    const jwe = await createGuestSessionToken({
      phoneHash,
      bookingCodes: ["BK-2026-TEST0001"],
    });
    const parts = jwe.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    assert.equal(await verifyGuestSessionToken(parts.join(".")), null);

    // Forged plaintext HS256 JWT signed with raw AUTH_SECRET must be rejected
    const rawSecret = new TextEncoder().encode(
      process.env.AUTH_SECRET || "veena-dev-only-secret-change-in-production"
    );
    const legacyJwt = await new SignJWT({
      purpose: "guest_bookings",
      bookingCodes: ["BK-2026-FORGED"],
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(rawSecret);
    assert.equal(await verifyGuestSessionToken(legacyJwt), null);
  });

  await runCheck("Guest Session", "Rejects expired JWE session tokens", async () => {
    const baseSecret =
      process.env.GUEST_SESSION_SECRET?.trim() ||
      process.env.AUTH_SECRET?.trim() ||
      "veena-dev-only-secret-change-in-production";
    const key = new Uint8Array(
      crypto
        .createHmac("sha256", baseSecret)
        .update("veena:guest-session:a256gcm:v2")
        .digest()
    );
    const expiredToken = await new EncryptJWT({
      sid: "abcdef1234567890abcdef1234567890",
      purpose: "guest_bookings",
      ph: hashGuestPhoneTail("9876543210"),
      bids: ["BK-2026-EXPIRED1"],
    })
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setIssuer("veena-driving-school")
      .setAudience("guest-portal")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .encrypt(key);
    assert.equal(await verifyGuestSessionToken(expiredToken), null);
  });

  await runCheck("Guest Session", "Cookie size stays well under 4096 bytes for 20 bookings", async () => {
    const codes = Array.from({ length: 20 }, (_, i) =>
      `BK-2026-${String(i).padStart(2, "0")}ABCD1234`
    );
    const token = await createGuestSessionToken({
      phoneHash: hashGuestPhoneTail("9876543210"),
      bookingCodes: codes,
    });
    assert.ok(
      Buffer.byteLength(token, "utf8") < 1800,
      `Expected cookie token < 1800 bytes, got ${Buffer.byteLength(token, "utf8")}`
    );
  });

  await runCheck("Guest Session", "Cross-guest phone isolation clears mismatched bookings", () => {
    const firstPhone = "9876543210";
    const secondPhone = "9123456789";
    const existing = {
      sid: "1234567890abcdef1234567890abcdef",
      purpose: "guest_bookings" as const,
      phoneHash: hashGuestPhoneTail(firstPhone),
      bookingCodes: ["BK-2026-GUESTONE"],
    };

    const sameGuest = mergeSessionBookingsForPhone(existing, firstPhone, ["BK-2026-GUESTTWO"]);
    assert.deepEqual(sameGuest.bookingCodes, ["BK-2026-GUESTTWO", "BK-2026-GUESTONE"]);

    const otherGuest = mergeSessionBookingsForPhone(existing, secondPhone, ["BK-2026-OTHER"]);
    assert.deepEqual(otherGuest.bookingCodes, ["BK-2026-OTHER"]);
    assert.notEqual(otherGuest.phoneHash, existing.phoneHash);
  });

  await runCheck("Guest Session", "Constant-time phone matching normalizes +91/0 prefixes", () => {
    assert.equal(phonesMatchConstantTime("+91 98765-43210", "9876543210"), true);
    assert.equal(phonesMatchConstantTime("09876543210", "9876543210"), true);
    assert.equal(phonesMatchConstantTime("9876543210", "9876543211"), false);
    assert.equal(phonesMatchConstantTime("1234", "1234"), false);
  });

  // 2. Booking Code Entropy & CSRF
  await runCheck("Booking Codes", "Generates high-entropy non-sequential Crockford Base32 codes", () => {
    const set = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = generateSecureBookingCode("BK-2026");
      assert.match(code, /^BK-2026-[0-9A-HJKMNP-TV-Z]{10}$/);
      set.add(code);
    }
    assert.equal(set.size, 200);
  });

  await runCheck("CSRF", "verifySameOrigin enforces host/origin, Sec-Fetch-Site, and JSON", () => {
    const okReq = new Request("http://localhost:3000/api/guest/bookings", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
    });
    assert.equal(verifySameOrigin(okReq, { requireJson: true }).ok, true);

    const crossSiteReq = new Request("http://localhost:3000/api/guest/bookings", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
        "content-type": "application/json",
      },
    });
    const crossRes = verifySameOrigin(crossSiteReq, { requireJson: true });
    assert.equal(crossRes.ok, false);
    if (!crossRes.ok) assert.equal(crossRes.status, 403);

    const badMimeReq = new Request("http://localhost:3000/api/guest/bookings", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "content-type": "text/plain",
      },
    });
    const mimeRes = verifySameOrigin(badMimeReq, { requireJson: true });
    assert.equal(mimeRes.ok, false);
    if (!mimeRes.ok) assert.equal(mimeRes.status, 415);
  });

  // 3. Timezone & Calendar Correctness (IST)
  await runCheck("Timezone", "IST midnight boundary & UTC-to-IST conversion", () => {
    // 2026-12-06T18:29:59Z is 2026-12-06 23:59:59 IST
    assert.equal(getIstDateKey(new Date("2026-12-06T18:29:59.000Z")), "2026-12-06");
    // 2026-12-06T18:30:00Z is 2026-12-07 00:00:00 IST (midnight boundary)
    assert.equal(getIstDateKey(new Date("2026-12-06T18:30:00.000Z")), "2026-12-07");

    // Midnight IST minutes calculation
    assert.equal(getIstNowMinutes(new Date("2026-12-06T18:30:00.000Z")), 0);
    assert.equal(getIstNowMinutes(new Date("2026-12-06T18:29:00.000Z")), 23 * 60 + 59);

    const bounds = getIstDayBounds("2026-12-07");
    assert.equal(bounds.startUtc.toISOString(), "2026-12-06T18:30:00.000Z");
    assert.equal(bounds.endUtc.toISOString(), "2026-12-07T18:30:00.000Z");
  });

  await runCheck("Timezone", "Month-end, year-end, leap-year, and invalid calendar dates", () => {
    assert.equal(addIstCalendarDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addIstCalendarDays("2026-01-31", 1), "2026-02-01");
    assert.equal(isValidCalendarDateKey("2028-02-29"), true);
    assert.equal(isValidCalendarDateKey("2026-02-29"), false);
    assert.equal(isValidCalendarDateKey("2026-02-31"), false);
    assert.equal(isValidCalendarDateKey("2026-13-01"), false);
    assert.equal(parseIstDate("2026-02-31"), null);
    assert.equal(isValidMonthKey("2026-12"), true);
    assert.equal(isValidMonthKey("2026-13"), false);
    assert.equal(isValidMonthKey("2026-00"), false);
    assert.equal(isValidTimeHHMM("07:00"), true);
    assert.equal(isValidTimeHHMM("24:00"), false);
    assert.ok(timeToMinutes("17:45") > timeToMinutes("07:00"));
  });

  await runCheck("Schedule Rules", "180-day booking window, standard slots, hold & fee clamping", () => {
    const today = "2026-12-07";
    const maxKey = getMaxGuestBookingDateKey(today);
    assert.equal(isWithinGuestBookingWindow(today, today), true);
    assert.equal(isWithinGuestBookingWindow("2026-12-06", today), false);
    assert.equal(isWithinGuestBookingWindow(maxKey, today), true);
    assert.equal(isWithinGuestBookingWindow(addIstCalendarDays(maxKey, 1), today), false);

    assert.equal(isStandardSlot(STANDARD_SLOTS[0].startTime, STANDARD_SLOTS[0].endTime), true);
    assert.equal(isStandardSlot("03:00", "03:45"), false);

    assert.equal(parseGuestHoldMinutes("5"), 15);
    assert.equal(parseGuestHoldMinutes("45"), 45);
    assert.equal(parseGuestHoldMinutes("99999"), 1440);
    assert.equal(parseGuestHoldMinutes("invalid"), 30);

    assert.equal(getAuthoritativePracticeFee("H_PRACTICE", "750"), 750);
    assert.equal(getAuthoritativePracticeFee("ROAD_PRACTICE", "10"), 600);
  });

  await runCheck("Timezone", "IST schedule stays invariant under America/New_York, UTC, and Asia/Tokyo TZ", () => {
    const script =
      "import { getIstDateKey, getIstDayBounds, getIstNowMinutes } from './src/lib/timezone.ts'; " +
      "const k = getIstDateKey(new Date('2026-12-06T18:30:00.000Z')); " +
      "const b = getIstDayBounds('2026-12-07'); " +
      "const m = getIstNowMinutes(new Date('2026-12-06T18:30:00.000Z')); " +
      "if (k !== '2026-12-07' || b.startUtc.toISOString() !== '2026-12-06T18:30:00.000Z' || m !== 0) process.exit(1);";

    for (const tz of ["America/New_York", "UTC", "Asia/Tokyo"]) {
      execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", script], {
        env: { ...process.env, TZ: tz },
        stdio: "pipe",
      });
    }
  });

  // 4. Reservation Lifecycle States
  await runCheck("Reservation Lifecycle", "Distinguishes holds, office verification, confirmed & expired", () => {
    const futureDate = parseIstDate(addIstCalendarDays(getIstDateKey(), 3))!;
    const now = new Date("2026-12-07T05:00:00.000Z");

    // Recent unpaid hold -> AWAITING_PAYMENT
    const activeHold = computeReservationLifecycle(
      {
        isGuest: true,
        status: "PENDING",
        scheduledDate: futureDate,
        startTime: "09:00",
        createdAt: new Date(now.getTime() - 10 * 60_000),
        payments: [],
      },
      30,
      now
    );
    assert.equal(activeHold.reservationState, "AWAITING_PAYMENT");
    assert.equal(activeHold.isExpiredUnpaid, false);

    // Abandoned unpaid hold (>30m) -> EXPIRED
    const abandoned = computeReservationLifecycle(
      {
        isGuest: true,
        status: "PENDING",
        scheduledDate: futureDate,
        startTime: "09:00",
        createdAt: new Date(now.getTime() - 35 * 60_000),
        payments: [],
      },
      30,
      now
    );
    assert.equal(abandoned.reservationState, "EXPIRED");
    assert.equal(abandoned.isExpiredUnpaid, true);

    // Pending office payment verification NEVER expires even after hours
    const pendingOffice = computeReservationLifecycle(
      {
        isGuest: true,
        status: "PENDING",
        scheduledDate: futureDate,
        startTime: "09:00",
        createdAt: new Date(now.getTime() - 180 * 60_000),
        payments: [{ status: "PENDING", isRefund: false }],
      },
      30,
      now
    );
    assert.equal(pendingOffice.reservationState, "PAYMENT_PENDING_VERIFICATION");
    assert.equal(pendingOffice.isExpiredUnpaid, false);

    // Confirmed never expires
    const confirmed = computeReservationLifecycle(
      {
        isGuest: true,
        status: "CONFIRMED",
        scheduledDate: futureDate,
        startTime: "09:00",
        createdAt: new Date(now.getTime() - 500 * 60_000),
        payments: [{ status: "PAID", isRefund: false }],
      },
      30,
      now
    );
    assert.equal(confirmed.reservationState, "CONFIRMED");
    assert.equal(confirmed.isExpiredUnpaid, false);

    // Cancelled due to expiration shows EXPIRED
    const alreadyExpired = computeReservationLifecycle(
      {
        isGuest: true,
        status: "CANCELLED",
        cancelledReason: EXPIRED_RESERVATION_REASON,
        scheduledDate: futureDate,
        startTime: "09:00",
        createdAt: new Date(now.getTime() - 500 * 60_000),
        payments: [],
      },
      30,
      now
    );
    assert.equal(alreadyExpired.reservationState, "EXPIRED");
  });
}

async function runLiveHttpChecks(baseUrl: string) {
  // 1. Unauthenticated protected portal endpoints
  for (const path of [
    "/api/admin/settings",
    "/api/bookings",
    "/api/payments",
    "/api/instructor/dashboard",
    "/api/student/dashboard",
  ]) {
    await runCheck("Portal Auth", `Unauthenticated GET ${path} returns 401`, async () => {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 401);
    });
  }

  for (const path of ["/admin", "/student", "/instructor"]) {
    await runCheck("Portal Auth", `Unauthenticated GET ${path} redirects to /login`, async () => {
      const res = await fetch(`${baseUrl}${path}`, { redirect: "manual" });
      assert.ok(res.status === 307 || res.status === 302, `Expected redirect, got ${res.status}`);
      const loc = res.headers.get("location") ?? "";
      assert.ok(loc.includes("/login"), `Expected /login redirect, got ${loc}`);
    });
  }

  // 2. Guest session tampering & no-store caching
  await runCheck("Guest Session HTTP", "Forged/tampered guest cookie returns empty bookings", async () => {
    const res = await fetch(`${baseUrl}/api/guest/bookings?mode=session`, {
      headers: { cookie: "veena_guest_token=tampered.invalid.token.value.here" },
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    const json = (await res.json()) as { bookings: unknown[]; guestProfile: unknown };
    assert.equal(json.bookings.length, 0);
    assert.equal(json.guestProfile, null);
  });

  // 3. CSRF & Content-Type enforcement
  for (const endpoint of [
    { method: "POST", path: "/api/guest/bookings" },
    { method: "PATCH", path: "/api/guest/bookings" },
    { method: "POST", path: "/api/guest/bookings/lookup" },
    { method: "POST", path: "/api/guest/payments" },
  ]) {
    await runCheck("CSRF HTTP", `Cross-origin ${endpoint.method} ${endpoint.path} returns 403`, async () => {
      const res = await fetch(`${baseUrl}${endpoint.path}`, {
        method: endpoint.method,
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
        body: "{}",
      });
      assert.equal(res.status, 403);
    });
  }

  // 4. Input validation & anti-enumeration
  await runCheck("Validation HTTP", "Invalid dates, months, slots, and tampered payment fields rejected", async () => {
    const badDate = await fetch(`${baseUrl}/api/guest/slots?date=2026-02-31`);
    assert.equal(badDate.status, 400);

    const badMonth = await fetch(`${baseUrl}/api/guest/slots?month=2026-13`);
    assert.equal(badMonth.status, 400);

    const hostUrl = new URL(baseUrl);
    const sameOriginHeaders = {
      "content-type": "application/json",
      origin: hostUrl.origin,
      "sec-fetch-site": "same-origin",
    };

    const nonStdSlot = await fetch(`${baseUrl}/api/guest/bookings`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({
        guestName: "Test Visitor",
        guestPhone: "9876543210",
        sessionType: "H_PRACTICE",
        scheduledDate: addIstCalendarDays(getIstDateKey(), 1),
        startTime: "03:00",
        endTime: "03:45",
      }),
    });
    assert.equal(nonStdSlot.status, 400);

    const privilegedField = await fetch(`${baseUrl}/api/guest/payments`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({
        bookingCode: "BK-2026-NONEXIST",
        guestPhone: "9876543210",
        paymentMethod: "UPI",
        transactionRef: "UPI-REF-12345",
        status: "PAID",
      }),
    });
    assert.equal(privilegedField.status, 400);

    const onlineUnconfigured = await fetch(`${baseUrl}/api/guest/payments`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({
        bookingCode: "BK-2026-NONEXIST",
        guestPhone: "9876543210",
        paymentMethod: "ONLINE_GATEWAY",
        transactionRef: "GW-REF-12345",
      }),
    });
    assert.equal(onlineUnconfigured.status, 400);

    const negativeAmount = await fetch(`${baseUrl}/api/guest/payments`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({
        bookingCode: "BK-2026-NONEXIST",
        guestPhone: "9876543210",
        paymentMethod: "UPI",
        transactionRef: "UPI-REF-12345",
        amountPaid: -500,
      }),
    });
    assert.equal(negativeAmount.status, 400);

    const malformedBookingJson = await fetch(`${baseUrl}/api/guest/bookings`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: "{bad-json",
    });
    assert.equal(malformedBookingJson.status, 400);

    const malformedPaymentJson = await fetch(`${baseUrl}/api/guest/payments`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: "{bad-json",
    });
    assert.equal(malformedPaymentJson.status, 400);
  });

  await runCheck("Authorization HTTP", "Rejects phone-only, code-only, ID-only lookups and unauthenticated cron", async () => {
    const phoneOnlyGet = await fetch(`${baseUrl}/api/guest/bookings?phone=9876543210`);
    assert.equal(phoneOnlyGet.status, 400);

    const codeOnlyGet = await fetch(`${baseUrl}/api/guest/bookings?bookingCode=BK-2026-TEST0001`);
    assert.equal(codeOnlyGet.status, 400);

    const idOnlyGet = await fetch(`${baseUrl}/api/guest/bookings?id=nonexistent-id`);
    assert.equal(idOnlyGet.status, 400);

    const hostUrl = new URL(baseUrl);
    const sameOriginHeaders = {
      "content-type": "application/json",
      origin: hostUrl.origin,
      "sec-fetch-site": "same-origin",
    };

    const lookupPhoneOnly = await fetch(`${baseUrl}/api/guest/bookings/lookup`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({ phone: "9876543210" }),
    });
    assert.equal(lookupPhoneOnly.status, 400);

    const lookupCodeOnly = await fetch(`${baseUrl}/api/guest/bookings/lookup`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: JSON.stringify({ bookingCode: "BK-2026-TEST0001" }),
    });
    assert.equal(lookupCodeOnly.status, 400);

    const lookupMalformed = await fetch(`${baseUrl}/api/guest/bookings/lookup`, {
      method: "POST",
      headers: sameOriginHeaders,
      body: "{not-json",
    });
    assert.equal(lookupMalformed.status, 400);

    const deleteCrossOrigin = await fetch(`${baseUrl}/api/guest/bookings`, {
      method: "DELETE",
      headers: {
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(deleteCrossOrigin.status, 403);

    const deleteSameOrigin = await fetch(`${baseUrl}/api/guest/bookings`, {
      method: "DELETE",
      headers: {
        origin: hostUrl.origin,
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(deleteSameOrigin.status, 200);
    assert.match(deleteSameOrigin.headers.get("set-cookie") ?? "", /Max-Age=0/i);

    const cronUnauth = await fetch(`${baseUrl}/api/cron/expire-guest-reservations`);
    assert.ok(cronUnauth.status === 401 || cronUnauth.status === 503);
  });

  // 5. Public data PII leak check
  await runCheck("Privacy HTTP", "/api/public/data contains zero private student/instructor PII", async () => {
    const res = await fetch(`${baseUrl}/api/public/data`);
    assert.equal(res.status, 200);
    const text = await res.text();
    for (const forbidden of [
      "licenceNumber",
      "learnerLicenceNumber",
      "drivingLicenceNumber",
      "emergencyContact",
      "dateOfBirth",
      "passwordHash",
    ]) {
      assert.equal(text.includes(forbidden), false, `Found forbidden field ${forbidden}`);
    }
  });

  // 6. Rate limiting & consistent 404 on lookup
  await runCheck("Rate Limit HTTP", "POST /api/guest/bookings/lookup returns 404 then 429 on burst", async () => {
    const hostUrl = new URL(baseUrl);
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await fetch(`${baseUrl}/api/guest/bookings/lookup`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: hostUrl.origin,
          "sec-fetch-site": "same-origin",
        },
        body: JSON.stringify({
          bookingCode: "BK-2026-RATELIMITTEST",
          phone: "9876543210",
        }),
      });
      if (res.status === 429) {
        assert.ok(Number(res.headers.get("retry-after")) >= 1);
        saw429 = true;
        break;
      }
      assert.equal(res.status, 404);
    }
    assert.equal(saw429, true, "Expected 429 rate limit response after repeated lookup attempts");
  });

  // 7. Performance latency measurements (read-only)
  const today = getIstDateKey();
  const month = today.slice(0, 7);
  const endpoints = [
    { label: "GET /guest (SSR)", path: "/guest" },
    { label: "GET /api/guest/slots?scope=month", path: `/api/guest/slots?month=${month}&scope=month` },
    { label: "GET /api/guest/slots?scope=day", path: `/api/guest/slots?date=${today}&scope=day` },
    { label: "GET /api/guest/slots (full)", path: `/api/guest/slots?date=${today}&month=${month}` },
    { label: "GET /api/guest/bookings?mode=session", path: "/api/guest/bookings?mode=session" },
  ];

  console.log("\n--- Read-Only Endpoint Latency Measurements ---");
  for (const ep of endpoints) {
    const t0 = performance.now();
    const res = await fetch(`${baseUrl}${ep.path}`);
    await res.arrayBuffer();
    const elapsedMs = Math.round(performance.now() - t0);
    console.log(`${ep.label}: status=${res.status} time=${elapsedMs}ms`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const unitOnly = args.includes("--unit-only");
  const baseUrlArg = args.find((a) => a.startsWith("--baseUrl="));
  const baseUrl = baseUrlArg ? baseUrlArg.split("=")[1] : "http://localhost:3000";

  await runUnitChecks();
  if (!unitOnly) {
    await runLiveHttpChecks(baseUrl);
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nVerification Summary: ${results.length - failed.length}/${results.length} passed.`);
  for (const r of results) {
    console.log(`[${r.passed ? "PASS" : "FAIL"}] (${r.category}) ${r.name}${r.detail ? ` -> ${r.detail}` : ""}`);
  }

  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
