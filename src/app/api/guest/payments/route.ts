import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateShortCode } from "@/lib/codes";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { getAuthoritativePracticeFee } from "@/lib/guest-schedule";
import {
  acquireBookingSlotLocks,
  computeReservationLifecycle,
  EXPIRED_RESERVATION_REASON,
  getGuestHoldMinutes,
  promoteNextInHQueueTx,
} from "@/lib/guest-reservations";
import {
  attachGuestSessionCookie,
  hashGuestPhoneTail,
  mergeSessionBookingsForPhone,
  phonesMatchConstantTime,
  readGuestSessionFromRequest,
  safeHashEqual,
} from "@/lib/guest-session";
import { getIstDateKey, getIstNowMinutes, timeToMinutes } from "@/lib/timezone";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

const guestPaymentSchema = z
  .object({
    bookingCode: z.string().trim().min(4).max(40),
    guestPhone: z.string().trim().max(20).optional().or(z.literal("")),
    amountPaid: z.number().int().positive().max(100000).optional(),
    paymentMethod: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CARD", "ONLINE_GATEWAY"]),
    transactionRef: z.string().trim().max(120).optional().or(z.literal("")),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

class GuestPaymentError extends Error {
  status: number;
  code?: string;
  authoritativeFee?: number;
  constructor(
    message: string,
    status = 409,
    extra?: { code?: string; authoritativeFee?: number }
  ) {
    super(message);
    this.status = status;
    this.code = extra?.code;
    this.authoritativeFee = extra?.authoritativeFee;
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
    const ipRate = checkRateLimit(`guest-pay-ip:${ip}`, 15, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: `Too many payment submissions. Try again in ${ipRate.retryAfterSeconds}s.` },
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
    const parsed = guestPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment details." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const bookingCode = parsed.data.bookingCode.toUpperCase();
    const codeRate = checkRateLimit(`guest-pay-code:${bookingCode}`, 10, 15 * 60 * 1000);
    if (!codeRate.allowed) {
      return NextResponse.json(
        {
          error: `Too many payment attempts for this booking. Try again in ${codeRate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            "Retry-After": String(codeRate.retryAfterSeconds),
          },
        }
      );
    }

    const gateway = getPaymentGatewayStatus();
    if (!gateway.supportedMethods.includes(parsed.data.paymentMethod)) {
      return NextResponse.json(
        { error: "Selected payment method is not currently enabled." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const isCash = parsed.data.paymentMethod === "CASH";
    const rawRef = parsed.data.transactionRef?.trim() || "";
    const trimmedRef = isCash ? null : rawRef || null;

    if (!isCash && (!trimmedRef || trimmedRef.length < 4)) {
      return NextResponse.json(
        { error: "Transaction / UPI reference number (min 4 characters) is required." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const cashNote = isCash && rawRef ? rawRef : null;
    const guestSession = await readGuestSessionFromRequest(req);
    const submittedPhone = parsed.data.guestPhone?.trim() || "";
    const todayKey = getIstDateKey();
    const nowMinutesIst = getIstNowMinutes();

    type TxOutcome =
      | {
          kind: "expired";
        }
      | {
          kind: "created" | "idempotent";
          payment: {
            id: string;
            receiptNumber: string;
            amountPaid: number;
            totalCourseFee: number;
            paymentMethod: string;
            transactionRef: string | null;
            status: string;
            paymentDate: Date;
          };
          bookingCode: string;
          bookingStatus: string;
          guestName: string | null;
          guestPhone: string | null;
          usedPhoneFallback: boolean;
        };

    let outcome: TxOutcome | null = null;
    const lockKeys = [
      `guest-payment:${bookingCode}`,
      ...(trimmedRef ? [`payment-ref:${trimmedRef.toLowerCase()}`] : []),
    ];

    for (let attempt = 0; attempt < 4; attempt++) {
      const receiptNumber = generateShortCode("VDS-RCP");
      try {
        outcome = await prisma.$transaction(
          async (tx): Promise<TxOutcome> => {
            await acquireBookingSlotLocks(tx, lockKeys);

            const booking = await tx.booking.findFirst({
              where: {
                bookingCode,
                isGuest: true,
              },
              include: {
                payments: {
                  where: { isRefund: false, status: { in: ["PAID", "PENDING", "PARTIAL"] } },
                  orderBy: { createdAt: "desc" },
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
              },
            });

            if (!booking) {
              throw new GuestPaymentError(
                "Booking reference not found or could not be verified.",
                404
              );
            }

            const sessionOwnsCode = Boolean(
              guestSession &&
                guestSession.bookingCodes.includes(booking.bookingCode) &&
                (!guestSession.phoneHash ||
                  safeHashEqual(guestSession.phoneHash, hashGuestPhoneTail(booking.guestPhone)))
            );
            const phoneMatches =
              Boolean(submittedPhone) && phonesMatchConstantTime(booking.guestPhone, submittedPhone);

            if (!sessionOwnsCode && !phoneMatches) {
              throw new GuestPaymentError(
                "Booking reference not found or could not be verified.",
                404
              );
            }

            if (booking.status === "CANCELLED") {
              if (booking.cancelledReason === EXPIRED_RESERVATION_REASON) {
                return { kind: "expired" };
              }
              throw new GuestPaymentError(
                "Cannot submit payment for a cancelled booking.",
                400
              );
            }

            if (booking.status === "COMPLETED") {
              throw new GuestPaymentError(
                "Cannot submit payment for an already completed session.",
                400
              );
            }

            const holdMinutes = await getGuestHoldMinutes(tx);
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

            if (lifecycle.isExpiredUnpaid) {
              const wasActiveH = booking.sessionType === "H_PRACTICE" && booking.status === "PENDING";
              await tx.booking.update({
                where: { id: booking.id },
                data: {
                  status: "CANCELLED",
                  cancelledReason: EXPIRED_RESERVATION_REASON,
                  queuePosition: null,
                },
              });
              await tx.bookingQueue.updateMany({
                where: { bookingId: booking.id, status: "WAITING" },
                data: { status: "EXPIRED" },
              });
              if (wasActiveH) {
                await promoteNextInHQueueTx(
                  tx,
                  booking.scheduledDate,
                  booking.startTime,
                  booking.endTime
                );
              }
              return { kind: "expired" };
            }

            const bookingDateKey = getIstDateKey(booking.scheduledDate);
            const slotStartMinutes = timeToMinutes(booking.startTime);
            if (
              bookingDateKey < todayKey ||
              (bookingDateKey === todayKey &&
                Number.isFinite(slotStartMinutes) &&
                slotStartMinutes <= nowMinutesIst)
            ) {
              throw new GuestPaymentError(
                "Cannot submit payment for a past session time slot.",
                400
              );
            }

            // Idempotency check if payment already submitted for this booking
            if (booking.payments.length > 0) {
              const existing = booking.payments[0];
              const sameMethod = existing.paymentMethod === parsed.data.paymentMethod;
              const sameRef = isCash
                ? existing.transactionRef === null
                : Boolean(
                    trimmedRef &&
                      existing.transactionRef &&
                      existing.transactionRef.toLowerCase() === trimmedRef.toLowerCase()
                  );
              if (existing.status === "PENDING" && sameMethod && sameRef) {
                return {
                  kind: "idempotent",
                  payment: {
                    id: existing.id,
                    receiptNumber: existing.receiptNumber,
                    amountPaid: existing.amountPaid,
                    totalCourseFee: existing.totalCourseFee,
                    paymentMethod: existing.paymentMethod,
                    transactionRef: existing.transactionRef,
                    status: existing.status,
                    paymentDate: existing.paymentDate,
                  },
                  bookingCode: booking.bookingCode,
                  bookingStatus: booking.status,
                  guestName: booking.guestName,
                  guestPhone: booking.guestPhone,
                  usedPhoneFallback: !sessionOwnsCode && phoneMatches,
                };
              }

              throw new GuestPaymentError(
                `A payment (${existing.receiptNumber}, ${existing.status}) already exists for this booking.`,
                409
              );
            }

            const feeKey =
              booking.sessionType === "H_PRACTICE" ? "h_practice_fee" : "road_practice_fee";
            const feeSetting = await tx.schoolSetting.findUnique({ where: { key: feeKey } });
            const authoritativeFee = getAuthoritativePracticeFee(
              booking.sessionType === "ROAD_PRACTICE" ? "ROAD_PRACTICE" : "H_PRACTICE",
              feeSetting?.value
            );

            if (
              parsed.data.amountPaid !== undefined &&
              parsed.data.amountPaid !== authoritativeFee
            ) {
              throw new GuestPaymentError(
                `The official session fee is INR ${authoritativeFee}. Please review the updated amount and submit again.`,
                409,
                { code: "FEE_CHANGED", authoritativeFee }
              );
            }

            if (trimmedRef) {
              const duplicateRef = await tx.paymentRecord.findFirst({
                where: {
                  transactionRef: { equals: trimmedRef, mode: "insensitive" },
                  isRefund: false,
                },
                select: { receiptNumber: true },
              });
              if (duplicateRef) {
                throw new GuestPaymentError(
                  "This transaction reference has already been submitted for another payment.",
                  409
                );
              }
            }

            const combinedNotes = [
              parsed.data.notes?.trim() || `Guest booking payment for ${booking.bookingCode}`,
              cashNote ? `Counter note: ${cashNote}` : null,
            ]
              .filter(Boolean)
              .join(" • ")
              .slice(0, 300);

            // Honest verification workflow: office admin verifies and marks PAID
            const payment = await tx.paymentRecord.create({
              data: {
                receiptNumber,
                studentId: null,
                bookingId: booking.id,
                isGuest: true,
                guestName: booking.guestName,
                guestPhone: booking.guestPhone,
                guestEmail: booking.guestEmail,
                amountPaid: authoritativeFee,
                totalCourseFee: authoritativeFee,
                paymentMethod: parsed.data.paymentMethod,
                transactionRef: trimmedRef,
                status: "PENDING",
                recordedById: null,
                notes: combinedNotes,
                isRefund: false,
              },
              select: {
                id: true,
                receiptNumber: true,
                amountPaid: true,
                totalCourseFee: true,
                paymentMethod: true,
                transactionRef: true,
                status: true,
                paymentDate: true,
              },
            });

            return {
              kind: "created",
              payment,
              bookingCode: booking.bookingCode,
              bookingStatus: booking.status,
              guestName: booking.guestName,
              guestPhone: booking.guestPhone,
              usedPhoneFallback: !sessionOwnsCode && phoneMatches,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );
        break;
      } catch (err) {
        if (err instanceof GuestPaymentError) {
          return NextResponse.json(
            {
              error: err.message,
              ...(err.code ? { code: err.code } : {}),
              ...(err.authoritativeFee !== undefined
                ? { authoritativeFee: err.authoritativeFee }
                : {}),
            },
            { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
          );
        }
        const retryable =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          (err.code === "P2034" || err.code === "P2002");
        if (retryable && attempt < 3) {
          await new Promise((r) => setTimeout(r, 40 + attempt * 25));
          continue;
        }
        throw err;
      }
    }

    if (!outcome) {
      return NextResponse.json(
        { error: "Could not submit payment due to high concurrency. Please retry." },
        { status: 409, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (outcome.kind === "expired") {
      return NextResponse.json(
        {
          error:
            "This temporary reservation has expired because payment was not submitted within the hold window. Please book a new slot.",
          code: "RESERVATION_EXPIRED",
        },
        { status: 410, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (outcome.kind === "created") {
      const admins = await prisma.user.findMany({
        where: { role: "ADMIN", isActive: true },
        select: { id: true },
      });
      for (const admin of admins) {
        await dispatchNotification({
          userId: admin.id,
          title: `Guest Payment Pending Verification (${outcome.payment.receiptNumber})`,
          message: `${outcome.guestName ?? "Guest"} submitted INR ${outcome.payment.amountPaid} via ${outcome.payment.paymentMethod} for booking ${outcome.bookingCode}.`,
          type: "PAYMENT",
          linkUrl: "/admin/payments",
        });
      }
    }

    const res = NextResponse.json(
      {
        payment: outcome.payment,
        bookingCode: outcome.bookingCode,
        bookingStatus: outcome.bookingStatus,
        ...(outcome.kind === "idempotent" ? { idempotent: true } : {}),
      },
      {
        status: outcome.kind === "idempotent" ? 200 : 201,
        headers: PRIVATE_NO_STORE_HEADERS,
      }
    );

    if (outcome.usedPhoneFallback && outcome.guestPhone) {
      const merged = mergeSessionBookingsForPhone(guestSession, outcome.guestPhone, [
        outcome.bookingCode,
      ]);
      return await attachGuestSessionCookie(res, merged);
    }

    return res;
  } catch (err) {
    console.error("[Guest Payment Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to record guest payment." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
