import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateSecureBookingCode } from "@/lib/codes";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import {
  acquireBookingSlotLocks,
  computeReservationLifecycle,
  EXPIRED_RESERVATION_REASON,
  expireAbandonedGuestReservations,
  getGuestHoldMinutes,
  promoteNextInHQueueTx,
} from "@/lib/guest-reservations";
import {
  getAuthoritativePracticeFee,
  isStandardSlot,
  isWithinGuestBookingWindow,
} from "@/lib/guest-schedule";
import {
  getIstDateKey,
  getIstDayBounds,
  getIstNowMinutes,
  isValidCalendarDateKey,
  isValidTimeHHMM,
  parseIstDate,
  timeToMinutes,
  timesOverlap,
} from "@/lib/timezone";
import {
  attachGuestSessionCookie,
  clearGuestSessionCookie,
  hashGuestPhoneTail,
  maskPhoneNumber,
  mergeSessionBookingsForPhone,
  normalizePhoneTail,
  phonesMatchConstantTime,
  readGuestSessionFromRequest,
  safeHashEqual,
} from "@/lib/guest-session";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

const guestBookingSchema = z
  .object({
    guestName: z.string().trim().min(2, "Full name is required").max(120),
    guestPhone: z.string().trim().min(10, "Valid 10-digit mobile number is required").max(20),
    guestEmail: z.string().trim().email("Invalid email address").max(120).optional().or(z.literal("")),
    sessionType: z.enum(["H_PRACTICE", "ROAD_PRACTICE"]),
    scheduledDate: z.string().trim().min(10).max(10),
    startTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
    endTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
    instructorId: z.string().trim().max(64).optional().or(z.literal("")),
    practiceSessionId: z.string().trim().max(64).optional().or(z.literal("")),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const guestCancelSchema = z
  .object({
    action: z.literal("CANCEL_UNPAID"),
    bookingCode: z.string().trim().min(4).max(40),
  })
  .strict();

export const GUEST_BOOKING_SELECT = {
  id: true,
  bookingCode: true,
  isGuest: true,
  guestName: true,
  guestPhone: true,
  guestEmail: true,
  sessionType: true,
  scheduledDate: true,
  startTime: true,
  endTime: true,
  status: true,
  dailyStatus: true,
  queuePosition: true,
  cancelledReason: true,
  notes: true,
  createdAt: true,
  instructor: { select: { instructorCode: true, user: { select: { fullName: true } } } },
  vehicle: { select: { registrationNumber: true, makeModel: true } },
  payments: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      receiptNumber: true,
      amountPaid: true,
      totalCourseFee: true,
      paymentMethod: true,
      transactionRef: true,
      status: true,
      paymentDate: true,
      isRefund: true,
    },
  },
};

export function formatSanitizedGuestBooking(
  booking: Prisma.BookingGetPayload<{ select: typeof GUEST_BOOKING_SELECT }>,
  holdMinutes: number
) {
  const lifecycle = computeReservationLifecycle(
    {
      isGuest: booking.isGuest,
      status: booking.status,
      cancelledReason: booking.cancelledReason,
      scheduledDate: booking.scheduledDate,
      startTime: booking.startTime,
      createdAt: booking.createdAt,
      payments: booking.payments,
    },
    holdMinutes
  );

  return {
    ...booking,
    guestPhone: maskPhoneNumber(booking.guestPhone),
    reservationState: lifecycle.reservationState,
    holdExpiresAt: lifecycle.holdExpiresAt,
    payments: booking.payments.map((p) => ({
      id: p.id,
      receiptNumber: p.receiptNumber,
      amountPaid: p.amountPaid,
      totalCourseFee: p.totalCourseFee,
      paymentMethod: p.paymentMethod,
      transactionRef: p.transactionRef,
      status: p.status,
      paymentDate: p.paymentDate,
    })),
  };
}

class GuestBookingError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode")?.trim() ?? "";

    if (mode === "session") {
      const session = await readGuestSessionFromRequest(req);
      if (!session || session.bookingCodes.length === 0) {
        return NextResponse.json(
          { bookings: [], guestProfile: null },
          { headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const holdMinutes = await getGuestHoldMinutes(prisma);
      await expireAbandonedGuestReservations(prisma, {
        bookingCodes: session.bookingCodes,
        holdMinutes,
      });

      const rawBookings = await prisma.booking.findMany({
        where: {
          isGuest: true,
          bookingCode: { in: session.bookingCodes },
        },
        orderBy: [{ scheduledDate: "desc" }, { createdAt: "desc" }],
        select: GUEST_BOOKING_SELECT,
      });

      // Strict cross-guest isolation: if session carries phoneHash, only return matching phone records
      const ownedBookings = session.phoneHash
        ? rawBookings.filter((b) => {
            const bHash = hashGuestPhoneTail(b.guestPhone);
            return bHash ? safeHashEqual(bHash, session.phoneHash) : false;
          })
        : rawBookings;

      const sanitizedBookings = ownedBookings.map((b) =>
        formatSanitizedGuestBooking(b, holdMinutes)
      );

      const firstBooking = ownedBookings[0];
      const maskedPhone = firstBooking ? maskPhoneNumber(firstBooking.guestPhone) : null;

      return NextResponse.json(
        {
          bookings: sanitizedBookings,
          guestProfile: firstBooking
            ? {
                name: firstBooking.guestName ?? null,
                maskedPhone,
              }
            : null,
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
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

    const bookingCode = url.searchParams.get("bookingCode")?.trim().toUpperCase() ?? "";
    const phone = url.searchParams.get("phone")?.trim() ?? "";

    if (!bookingCode || !phone || normalizePhoneTail(phone).length < 8) {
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

    if (!booking || !phonesMatchConstantTime(booking.guestPhone, phone)) {
      return NextResponse.json(
        { error: "No guest booking matched that reference code and phone number." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const existingSession = await readGuestSessionFromRequest(req);
    const merged = mergeSessionBookingsForPhone(existingSession, booking.guestPhone ?? phone, [
      booking.bookingCode,
    ]);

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
    const rate = checkRateLimit(`guest-book:${ip}`, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many booking requests. Try again in ${rate.retryAfterSeconds}s.` },
        {
          status: 429,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = guestBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking details." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const phoneTail = normalizePhoneTail(parsed.data.guestPhone);
    if (phoneTail.length < 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!isValidTimeHHMM(parsed.data.startTime) || !isValidTimeHHMM(parsed.data.endTime)) {
      return NextResponse.json(
        { error: "Invalid slot start or end time." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (timeToMinutes(parsed.data.startTime) >= timeToMinutes(parsed.data.endTime)) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const practiceSessionId = parsed.data.practiceSessionId?.trim() || null;
    if (!practiceSessionId && !isStandardSlot(parsed.data.startTime, parsed.data.endTime)) {
      return NextResponse.json(
        { error: "Please choose one of the school's official practice time slots." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!isValidCalendarDateKey(parsed.data.scheduledDate)) {
      return NextResponse.json(
        { error: "Invalid scheduled date." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const dateObj = parseIstDate(parsed.data.scheduledDate);
    if (!dateObj) {
      return NextResponse.json(
        { error: "Invalid scheduled date." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const dateKey = getIstDateKey(dateObj);
    const todayKey = getIstDateKey();

    if (dateKey < todayKey) {
      return NextResponse.json(
        { error: "Cannot book a past date." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!isWithinGuestBookingWindow(dateKey, todayKey)) {
      return NextResponse.json(
        { error: "Bookings can only be made within the next 180 days." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (dateKey === todayKey && timeToMinutes(parsed.data.startTime) <= getIstNowMinutes()) {
      return NextResponse.json(
        { error: "That time slot has already passed for today. Please choose an upcoming slot." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const existingSession = await readGuestSessionFromRequest(req);
    const requestPhoneHash = hashGuestPhoneTail(phoneTail);

    // Idempotent retry check for verified guest session holding the exact same active unpaid slot
    if (
      existingSession &&
      existingSession.bookingCodes.length > 0 &&
      existingSession.phoneHash &&
      requestPhoneHash &&
      safeHashEqual(existingSession.phoneHash, requestPhoneHash)
    ) {
      const holdMinutes = await getGuestHoldMinutes(prisma);
      const { startUtc, endUtc } = getIstDayBounds(dateKey);
      const existingOwned = await prisma.booking.findFirst({
        where: {
          isGuest: true,
          bookingCode: { in: existingSession.bookingCodes },
          sessionType: parsed.data.sessionType,
          scheduledDate: { gte: startUtc, lt: endUtc },
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          status: { in: ["PENDING", "WAITING"] },
        },
        select: GUEST_BOOKING_SELECT,
      });

      if (existingOwned && phonesMatchConstantTime(existingOwned.guestPhone, phoneTail)) {
        const lifecycle = computeReservationLifecycle(
          {
            isGuest: existingOwned.isGuest,
            status: existingOwned.status,
            cancelledReason: existingOwned.cancelledReason,
            scheduledDate: existingOwned.scheduledDate,
            startTime: existingOwned.startTime,
            createdAt: existingOwned.createdAt,
            payments: existingOwned.payments,
          },
          holdMinutes
        );
        if (!lifecycle.isExpiredUnpaid && lifecycle.reservationState === "AWAITING_PAYMENT") {
          const feeKey =
            parsed.data.sessionType === "H_PRACTICE" ? "h_practice_fee" : "road_practice_fee";
          const feeSetting = await prisma.schoolSetting.findUnique({ where: { key: feeKey } });
          const feeAmount = getAuthoritativePracticeFee(parsed.data.sessionType, feeSetting?.value);
          return NextResponse.json(
            {
              booking: formatSanitizedGuestBooking(existingOwned, holdMinutes),
              feeAmount,
              idempotent: true,
            },
            { status: 200, headers: PRIVATE_NO_STORE_HEADERS }
          );
        }
      }
    }

    const requestedInstructorId = parsed.data.instructorId?.trim() || null;
    if (requestedInstructorId) {
      const inst = await prisma.instructorProfile.findFirst({
        where: { id: requestedInstructorId, isActive: true },
        select: { id: true },
      });
      if (!inst) {
        return NextResponse.json(
          { error: "Selected instructor is unavailable." },
          { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
    }

    const normalizedPhone = parsed.data.guestPhone.trim();
    const istYear = dateKey.slice(0, 4);

    let txResult: Awaited<ReturnType<typeof runGuestBookingTx>> | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const bookingCode = generateSecureBookingCode(`BK-${istYear}`);
      try {
        txResult = await runGuestBookingTx({
          guestName: parsed.data.guestName.trim(),
          guestPhone: normalizedPhone,
          phoneTail,
          guestEmail: parsed.data.guestEmail?.trim().toLowerCase() || null,
          requestedInstructorId,
          practiceSessionId,
          sessionType: parsed.data.sessionType,
          dateObj,
          dateKey,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          notes: parsed.data.notes?.trim() || null,
          bookingCode,
        });
        break;
      } catch (err) {
        if (err instanceof GuestBookingError) {
          return NextResponse.json(
            { error: err.message },
            { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
          );
        }
        const retryable =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          (err.code === "P2034" || err.code === "P2002");
        if (retryable && attempt < 4) {
          await new Promise((r) => setTimeout(r, 40 + attempt * 25));
          continue;
        }
        throw err;
      }
    }

    if (!txResult) {
      return NextResponse.json(
        { error: "Could not complete booking due to high concurrency. Please retry." },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    for (const admin of admins) {
      await dispatchNotification({
        userId: admin.id,
        title: `New Guest Booking: ${txResult.booking.bookingCode}`,
        message: `${parsed.data.guestName.trim()} (${maskPhoneNumber(normalizedPhone) ?? "Guest"}) booked ${parsed.data.sessionType.replace("_", " ")} for ${dateKey} ${parsed.data.startTime}-${parsed.data.endTime}.`,
        type: "BOOKING",
        linkUrl: "/admin/bookings",
      });
    }

    const merged = mergeSessionBookingsForPhone(existingSession, phoneTail, [
      txResult.booking.bookingCode,
    ]);

    const res = NextResponse.json(
      {
        booking: formatSanitizedGuestBooking(txResult.booking, txResult.holdMinutes),
        feeAmount: txResult.feeAmount,
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
    );
    return await attachGuestSessionCookie(res, merged);
  } catch (err) {
    console.error("[Guest Booking Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to create guest booking." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const csrf = verifySameOrigin(req, { requireJson: true });
    if (!csrf.ok) {
      return NextResponse.json(
        { error: csrf.error },
        { status: csrf.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`guest-cancel:${ip}`, 20, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${rate.retryAfterSeconds}s.` },
        {
          status: 429,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const session = await readGuestSessionFromRequest(req);
    if (!session || session.bookingCodes.length === 0) {
      return NextResponse.json(
        { error: "Active guest session required." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = guestCancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cancellation payload." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const bookingCode = parsed.data.bookingCode.toUpperCase();
    if (!session.bookingCodes.includes(bookingCode)) {
      return NextResponse.json(
        { error: "Booking reference not found in your active guest session." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const holdMinutes = await getGuestHoldMinutes(prisma);

    const cancelledBooking = await prisma.$transaction(
      async (tx) => {
        const target = await tx.booking.findFirst({
          where: { bookingCode, isGuest: true },
          select: GUEST_BOOKING_SELECT,
        });

        if (!target) {
          throw new GuestBookingError("Booking not found.", 404);
        }

        if (session.phoneHash) {
          const bHash = hashGuestPhoneTail(target.guestPhone);
          if (!bHash || !safeHashEqual(bHash, session.phoneHash)) {
            throw new GuestBookingError("Booking not found in your session.", 404);
          }
        }

        const lockKey = `booking-slot:${getIstDateKey(target.scheduledDate)}:${target.sessionType}`;
        await acquireBookingSlotLocks(tx, [lockKey]);

        const fresh = await tx.booking.findUnique({
          where: { id: target.id },
          select: GUEST_BOOKING_SELECT,
        });
        if (!fresh) {
          throw new GuestBookingError("Booking not found.", 404);
        }

        const hasActivePayment = fresh.payments.some(
          (p) => !p.isRefund && (p.status === "PAID" || p.status === "PENDING" || p.status === "PARTIAL")
        );
        if (hasActivePayment) {
          throw new GuestBookingError(
            "Cannot cancel after payment has been submitted. Please contact the school office.",
            409
          );
        }

        if (fresh.status === "CANCELLED" || fresh.status === "COMPLETED") {
          return fresh;
        }

        const wasActiveH = fresh.sessionType === "H_PRACTICE" && fresh.status === "PENDING";

        const updated = await tx.booking.update({
          where: { id: fresh.id },
          data: {
            status: "CANCELLED",
            cancelledReason: "Cancelled by guest before payment",
            queuePosition: null,
          },
          select: GUEST_BOOKING_SELECT,
        });

        await tx.bookingQueue.updateMany({
          where: { bookingId: fresh.id, status: "WAITING" },
          data: { status: "CANCELLED" },
        });

        if (wasActiveH) {
          await promoteNextInHQueueTx(tx, fresh.scheduledDate, fresh.startTime, fresh.endTime);
        }

        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return NextResponse.json(
      { booking: formatSanitizedGuestBooking(cancelledBooking, holdMinutes) },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof GuestBookingError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
    console.error("[Guest Booking Cancel Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to cancel booking." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  const csrf = verifySameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json(
      { error: csrf.error },
      { status: csrf.status, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
  const res = NextResponse.json({ ok: true }, { headers: PRIVATE_NO_STORE_HEADERS });
  return clearGuestSessionCookie(res);
}

async function runGuestBookingTx(params: {
  guestName: string;
  guestPhone: string;
  phoneTail: string;
  guestEmail: string | null;
  requestedInstructorId: string | null;
  practiceSessionId: string | null;
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE";
  dateObj: Date;
  dateKey: string;
  startTime: string;
  endTime: string;
  notes: string | null;
  bookingCode: string;
}) {
  return prisma.$transaction(
    async (tx) => {
      let resolvedDate = params.dateObj;
      let resolvedDateKey = params.dateKey;
      let resolvedStart = params.startTime;
      let resolvedEnd = params.endTime;
      const resolvedPracticeSessionId = params.practiceSessionId;
      let explicitInstructorId = params.requestedInstructorId;
      let explicitVehicleId: string | null = null;

      if (resolvedPracticeSessionId) {
        await acquireBookingSlotLocks(tx, [`practice-session:${resolvedPracticeSessionId}`]);
        const ps = await tx.practiceSession.findUnique({
          where: { id: resolvedPracticeSessionId },
          include: {
            practiceType: { select: { sessionType: true } },
            bookings: {
              where: { status: { in: ["CONFIRMED", "PENDING", "WAITING"] } },
              select: { id: true },
            },
          },
        });
        if (!ps || ps.isOperationalDuty || ps.status === "CANCELLED" || !ps.practiceType) {
          throw new GuestBookingError("Selected scheduled practice session is no longer available.", 404);
        }
        if (ps.practiceType.sessionType !== params.sessionType) {
          throw new GuestBookingError("Practice session type mismatch.", 400);
        }
        resolvedDateKey = getIstDateKey(ps.scheduledDate);
        resolvedDate = parseIstDate(resolvedDateKey) ?? ps.scheduledDate;
        resolvedStart = ps.startTime;
        resolvedEnd = ps.endTime;
        explicitInstructorId = ps.instructorId;
        explicitVehicleId = ps.vehicleId ?? null;
      }

      const lockKeys = [
        `booking-slot:${resolvedDateKey}:${params.sessionType}`,
        ...(params.sessionType === "ROAD_PRACTICE"
          ? [`booking-day-instructors:${resolvedDateKey}`]
          : []),
        ...(resolvedPracticeSessionId ? [`practice-session:${resolvedPracticeSessionId}`] : []),
      ];
      await acquireBookingSlotLocks(tx, lockKeys);

      const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(resolvedDateKey);
      const holdMinutes = await getGuestHoldMinutes(tx);
      const now = new Date();

      // Atomically expire any abandoned unpaid guest holds on this IST day before counting capacity
      const dayGuestHolds = await tx.booking.findMany({
        where: {
          isGuest: true,
          scheduledDate: { gte: dayStart, lt: dayEnd },
          status: { in: ["PENDING", "WAITING"] },
        },
        include: {
          payments: {
            where: { isRefund: false, status: { in: ["PENDING", "PAID", "PARTIAL"] } },
            select: { status: true, isRefund: true },
          },
        },
      });

      const expiredHoldIds: string[] = [];
      const freedHSlots: Array<{ scheduledDate: Date; startTime: string; endTime: string }> = [];
      for (const h of dayGuestHolds) {
        if (computeReservationLifecycle(h, holdMinutes, now).isExpiredUnpaid) {
          expiredHoldIds.push(h.id);
          if (h.sessionType === "H_PRACTICE" && h.status === "PENDING") {
            freedHSlots.push({
              scheduledDate: h.scheduledDate,
              startTime: h.startTime,
              endTime: h.endTime,
            });
          }
        }
      }
      if (expiredHoldIds.length > 0) {
        await tx.booking.updateMany({
          where: { id: { in: expiredHoldIds } },
          data: {
            status: "CANCELLED",
            cancelledReason: EXPIRED_RESERVATION_REASON,
            queuePosition: null,
          },
        });
        await tx.bookingQueue.updateMany({
          where: { bookingId: { in: expiredHoldIds }, status: "WAITING" },
          data: { status: "EXPIRED" },
        });
        for (const slot of freedHSlots) {
          await promoteNextInHQueueTx(tx, slot.scheduledDate, slot.startTime, slot.endTime);
        }
      }

      if (resolvedPracticeSessionId) {
        const activePsCount = await tx.booking.count({
          where: {
            practiceSessionId: resolvedPracticeSessionId,
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
        });
        const psCap = await tx.practiceSession.findUnique({
          where: { id: resolvedPracticeSessionId },
          select: { capacity: true },
        });
        if (!psCap || activePsCount >= psCap.capacity) {
          throw new GuestBookingError("Selected practice session has reached full capacity.", 409);
        }
      }

      const feeKey = params.sessionType === "H_PRACTICE" ? "h_practice_fee" : "road_practice_fee";
      const [hCapSetting, rCapSetting, feeSetting, practiceType, dayBookings, activeInstructors] =
        await Promise.all([
          tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
          tx.schoolSetting.findUnique({ where: { key: "road_practice_capacity" } }),
          tx.schoolSetting.findUnique({ where: { key: feeKey } }),
          tx.practiceType.findUnique({
            where: { sessionType: params.sessionType },
            select: { id: true },
          }),
          tx.booking.findMany({
            where: {
              scheduledDate: { gte: dayStart, lt: dayEnd },
              status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
            },
            select: {
              id: true,
              isGuest: true,
              guestPhone: true,
              sessionType: true,
              startTime: true,
              endTime: true,
              status: true,
              queuePosition: true,
              instructorId: true,
              vehicleId: true,
            },
          }),
          tx.instructorProfile.findMany({
            where: { isActive: true, isAvailable: true },
            orderBy: { instructorCode: "asc" },
            select: {
              id: true,
              vehicles: {
                where: { isActive: true, status: { not: "MAINTENANCE" } },
                select: { id: true },
                take: 1,
              },
            },
          }),
        ]);

      // Prevent duplicate guest booking for the same phone on overlapping date/time
      const dup = dayBookings.find(
        (b) =>
          b.isGuest &&
          phonesMatchConstantTime(b.guestPhone, params.phoneTail) &&
          timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
      );
      if (dup) {
        throw new GuestBookingError(
          "You already have an active booking for this phone number overlapping that time slot.",
          409
        );
      }

      const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1") || 1);
      const roadCapacity = Math.max(1, Number(rCapSetting?.value ?? "3") || 3);
      const feeAmount = getAuthoritativePracticeFee(params.sessionType, feeSetting?.value);

      let resolvedInstructorId = explicitInstructorId ?? "";
      let resolvedVehicleId = explicitVehicleId;

      if (params.sessionType === "H_PRACTICE") {
        if (!resolvedInstructorId) {
          const firstInst = activeInstructors[0];
          if (!firstInst) {
            throw new GuestBookingError("No active instructors are currently available.", 400);
          }
          resolvedInstructorId = firstInst.id;
          resolvedVehicleId = firstInst.vehicles[0]?.id ?? null;
        } else {
          const instVehicle = await tx.vehicle.findFirst({
            where: {
              assignedInstructorId: resolvedInstructorId,
              isActive: true,
              status: { not: "MAINTENANCE" },
            },
            select: { id: true },
          });
          resolvedVehicleId = resolvedVehicleId ?? instVehicle?.id ?? null;
        }
      } else {
        // ROAD_PRACTICE: enforce capacity and instructor/vehicle conflict rules
        const overlappingActiveRoad = dayBookings.filter(
          (b) =>
            b.sessionType === "ROAD_PRACTICE" &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
        );
        if (overlappingActiveRoad.length >= roadCapacity) {
          throw new GuestBookingError(
            `All ${roadCapacity} road practice slots are occupied for ${resolvedStart}-${resolvedEnd}. Please choose another slot.`,
            409
          );
        }

        if (!resolvedInstructorId) {
          const availableInst = activeInstructors.find((inst) => {
            const instBusy = dayBookings.some(
              (b) =>
                b.instructorId === inst.id &&
                (b.status === "CONFIRMED" || b.status === "PENDING") &&
                timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
            );
            if (instBusy) return false;
            const vehId = inst.vehicles[0]?.id ?? null;
            if (!vehId) return true;
            return !dayBookings.some(
              (b) =>
                b.vehicleId === vehId &&
                (b.status === "CONFIRMED" || b.status === "PENDING") &&
                timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
            );
          });

          if (!availableInst) {
            throw new GuestBookingError(
              "All instructors and vehicles are occupied for this road practice slot. Please choose another time slot.",
              409
            );
          }
          resolvedInstructorId = availableInst.id;
          resolvedVehicleId = availableInst.vehicles[0]?.id ?? null;
        } else {
          const instructorConflict = dayBookings.find(
            (b) =>
              b.instructorId === resolvedInstructorId &&
              (b.status === "CONFIRMED" || b.status === "PENDING") &&
              timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
          );
          if (instructorConflict) {
            throw new GuestBookingError(
              "Selected instructor already has an overlapping session at this time. Choose another instructor or slot.",
              409
            );
          }

          if (!resolvedVehicleId) {
            const instVehicle = await tx.vehicle.findFirst({
              where: {
                assignedInstructorId: resolvedInstructorId,
                isActive: true,
                status: { not: "MAINTENANCE" },
              },
              select: { id: true },
            });
            resolvedVehicleId = instVehicle?.id ?? null;
          }

          if (resolvedVehicleId) {
            const vehicleConflict = dayBookings.find(
              (b) =>
                b.vehicleId === resolvedVehicleId &&
                (b.status === "CONFIRMED" || b.status === "PENDING") &&
                timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
            );
            if (vehicleConflict) {
              throw new GuestBookingError(
                "The assigned training vehicle is already booked for this time slot.",
                409
              );
            }
          }
        }
      }

      let status: "PENDING" | "WAITING" = "PENDING";
      let queuePosition: number | null = null;

      if (params.sessionType === "H_PRACTICE") {
        const overlappingActiveH = dayBookings.filter(
          (b) =>
            b.sessionType === "H_PRACTICE" &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
        );

        if (overlappingActiveH.length >= hCapacity) {
          const waitingH = dayBookings.filter(
            (b) =>
              b.sessionType === "H_PRACTICE" &&
              b.status === "WAITING" &&
              timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
          );
          status = "WAITING";
          queuePosition =
            waitingH.reduce((max, b) => Math.max(max, b.queuePosition ?? 0), 0) + 1;
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingCode: params.bookingCode,
          studentId: null,
          isGuest: true,
          guestName: params.guestName,
          guestPhone: params.guestPhone,
          guestEmail: params.guestEmail,
          instructorId: resolvedInstructorId,
          vehicleId: resolvedVehicleId,
          practiceTypeId: practiceType?.id ?? null,
          practiceSessionId: resolvedPracticeSessionId,
          sessionType: params.sessionType,
          scheduledDate: resolvedDate,
          startTime: resolvedStart,
          endTime: resolvedEnd,
          status,
          dailyStatus: status === "WAITING" ? "WAITING" : "SCHEDULED",
          queuePosition,
          notes: params.notes,
        },
        select: GUEST_BOOKING_SELECT,
      });

      if (status === "WAITING" && queuePosition !== null) {
        await tx.bookingQueue.create({
          data: {
            bookingId: booking.id,
            studentId: null,
            practiceTypeId: practiceType?.id ?? null,
            scheduledDate: resolvedDate,
            startTime: resolvedStart,
            position: queuePosition,
            status: "WAITING",
          },
        });
      }

      return { booking, feeAmount, holdMinutes };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}
