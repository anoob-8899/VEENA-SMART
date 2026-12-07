import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  expireAbandonedGuestReservations,
  getGuestHoldMinutes,
} from "@/lib/guest-reservations";
import {
  attachGuestSessionCookie,
  mergeSessionBookingsForPhone,
  normalizePhoneTail,
  phonesMatchConstantTime,
  readGuestSessionFromRequest,
} from "@/lib/guest-session";
import {
  formatSanitizedGuestBooking,
  GUEST_BOOKING_SELECT,
} from "../route";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

const lookupSchema = z
  .object({
    bookingCode: z.string().trim().min(4, "Booking reference code is required.").max(40),
    phone: z.string().trim().min(8, "Valid mobile number is required.").max(20),
  })
  .strict();

export async function POST(req: Request) {
  try {
    const csrf = verifySameOrigin(req, { requireJson: true });
    if (!csrf.ok) {
      return NextResponse.json(
        { error: csrf.error },
        { status: csrf.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const ip = getClientIp(req);
    const ipRate = checkRateLimit(`guest-lookup-ip:${ip}`, 20, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: `Too many lookup attempts. Try again in ${ipRate.retryAfterSeconds}s.` },
        {
          status: 429,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            "Retry-After": String(ipRate.retryAfterSeconds),
          },
        }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Both booking reference code and valid mobile number are required." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const bookingCode = parsed.data.bookingCode.toUpperCase();
    const phoneTail = normalizePhoneTail(parsed.data.phone);
    if (phoneTail.length < 8) {
      return NextResponse.json(
        { error: "Both booking reference code and valid mobile number are required." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const codeRate = checkRateLimit(`guest-lookup-code:${bookingCode}`, 10, 15 * 60 * 1000);
    if (!codeRate.allowed) {
      return NextResponse.json(
        { error: `Too many lookup attempts for this booking. Try again in ${codeRate.retryAfterSeconds}s.` },
        {
          status: 429,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            "Retry-After": String(codeRate.retryAfterSeconds),
          },
        }
      );
    }

    const holdMinutes = await getGuestHoldMinutes(prisma);
    await expireAbandonedGuestReservations(prisma, {
      bookingCodes: [bookingCode],
      holdMinutes,
    });

    const booking = await prisma.booking.findFirst({
      where: { bookingCode, isGuest: true },
      select: GUEST_BOOKING_SELECT,
    });

    if (!booking || !phonesMatchConstantTime(booking.guestPhone, parsed.data.phone)) {
      return NextResponse.json(
        { error: "No guest booking matched that reference code and phone number." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const existingSession = await readGuestSessionFromRequest(req);
    const merged = mergeSessionBookingsForPhone(
      existingSession,
      booking.guestPhone ?? phoneTail,
      [booking.bookingCode]
    );

    const res = NextResponse.json(
      { booking: formatSanitizedGuestBooking(booking, holdMinutes) },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
    return await attachGuestSessionCookie(res, merged);
  } catch (err) {
    console.error("[Guest Booking Lookup Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to look up booking." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
