import { Prisma, type PrismaClient } from "@prisma/client";
import { parseGuestHoldMinutes } from "./guest-schedule";
import {
  getIstDateKey,
  getIstDayBounds,
  getIstNowMinutes,
  timeToMinutes,
  timesOverlap,
} from "./timezone";

export const EXPIRED_RESERVATION_REASON = "EXPIRED_UNPAID_RESERVATION";

export type GuestReservationState =
  | "AWAITING_PAYMENT"
  | "PAYMENT_PENDING_VERIFICATION"
  | "CONFIRMED"
  | "EXPIRED"
  | "CANCELLED"
  | "COMPLETED";

export interface ReservationLifecycleInput {
  isGuest: boolean;
  status: string;
  cancelledReason?: string | null;
  scheduledDate: Date;
  startTime: string;
  createdAt: Date;
  payments?: Array<{ status: string; isRefund?: boolean }>;
}

export interface ReservationLifecycleResult {
  reservationState: GuestReservationState;
  holdExpiresAt: string | null;
  isExpiredUnpaid: boolean;
}

type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * Acquires deterministic, deadlock-free transaction-scoped PostgreSQL advisory locks
 * so concurrent booking / payment requests serialize cleanly on the target slot/resource.
 */
export async function acquireBookingSlotLocks(
  tx: Prisma.TransactionClient,
  keys: string[]
): Promise<void> {
  const uniqueSorted = Array.from(new Set(keys.filter(Boolean))).sort();
  for (const key of uniqueSorted) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key})::bigint)`;
  }
}

export async function getGuestHoldMinutes(client: PrismaLike): Promise<number> {
  const setting = await client.schoolSetting.findUnique({
    where: { key: "guest_reservation_hold_minutes" },
    select: { value: true },
  });
  return parseGuestHoldMinutes(setting?.value);
}

export function computeReservationLifecycle(
  booking: ReservationLifecycleInput,
  holdMinutes: number,
  now: Date = new Date()
): ReservationLifecycleResult {
  if (booking.status === "COMPLETED") {
    return {
      reservationState: "COMPLETED",
      holdExpiresAt: null,
      isExpiredUnpaid: false,
    };
  }

  if (booking.status === "CANCELLED") {
    return {
      reservationState:
        booking.cancelledReason === EXPIRED_RESERVATION_REASON ? "EXPIRED" : "CANCELLED",
      holdExpiresAt: null,
      isExpiredUnpaid: false,
    };
  }

  if (booking.status === "CONFIRMED") {
    return {
      reservationState: "CONFIRMED",
      holdExpiresAt: null,
      isExpiredUnpaid: false,
    };
  }

  const hasActivePayment = (booking.payments ?? []).some(
    (p) => !p.isRefund && (p.status === "PAID" || p.status === "PENDING" || p.status === "PARTIAL")
  );
  if (hasActivePayment) {
    return {
      reservationState: "PAYMENT_PENDING_VERIFICATION",
      holdExpiresAt: null,
      isExpiredUnpaid: false,
    };
  }

  if (!booking.isGuest) {
    return {
      reservationState: "AWAITING_PAYMENT",
      holdExpiresAt: null,
      isExpiredUnpaid: false,
    };
  }

  const holdExpiresAtDate = new Date(booking.createdAt.getTime() + holdMinutes * 60_000);
  const todayKey = getIstDateKey(now);
  const bookingDateKey = getIstDateKey(booking.scheduledDate);
  const nowMinutesIst = getIstNowMinutes(now);
  const startMinutes = timeToMinutes(booking.startTime);

  const slotPassed =
    bookingDateKey < todayKey ||
    (bookingDateKey === todayKey &&
      Number.isFinite(startMinutes) &&
      startMinutes <= nowMinutesIst);

  const holdElapsed = holdExpiresAtDate.getTime() <= now.getTime();
  const isExpiredUnpaid = holdElapsed || slotPassed;

  return {
    reservationState: isExpiredUnpaid ? "EXPIRED" : "AWAITING_PAYMENT",
    holdExpiresAt: holdExpiresAtDate.toISOString(),
    isExpiredUnpaid,
  };
}

/**
 * Promotes the next valid WAITING H-practice booking for an overlapping slot inside a transaction.
 */
export async function promoteNextInHQueueTx(
  tx: Prisma.TransactionClient,
  scheduledDate: Date,
  startTime: string,
  endTime?: string
): Promise<string | null> {
  const dateKey = getIstDateKey(scheduledDate);
  const { startUtc, endUtc } = getIstDayBounds(dateKey);

  const [hCapSetting, dayHBookings] = await Promise.all([
    tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
    tx.booking.findMany({
      where: {
        sessionType: "H_PRACTICE",
        scheduledDate: { gte: startUtc, lt: endUtc },
        status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
      },
      orderBy: [{ queuePosition: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        startTime: true,
        endTime: true,
        status: true,
        dailyStatus: true,
        queuePosition: true,
      },
    }),
  ]);

  const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
  const resolvedEnd = endTime ?? startTime;

  const occupied = dayHBookings.filter(
    (b) =>
      (b.status === "CONFIRMED" || b.status === "PENDING") &&
      b.dailyStatus !== "POSTPONED" &&
      (endTime
        ? timesOverlap(startTime, resolvedEnd, b.startTime, b.endTime)
        : b.startTime === startTime)
  ).length;

  if (occupied >= hCapacity) {
    return null;
  }

  const waitingForSlot = dayHBookings.filter(
    (b) =>
      b.status === "WAITING" &&
      (endTime
        ? timesOverlap(startTime, resolvedEnd, b.startTime, b.endTime)
        : b.startTime === startTime)
  );

  const next = waitingForSlot[0];
  if (!next) return null;

  await tx.booking.update({
    where: { id: next.id },
    data: {
      status: "CONFIRMED",
      dailyStatus: "CALLED",
      dailyStatusUpdatedAt: new Date(),
      queuePosition: null,
    },
  });

  await tx.bookingQueue.updateMany({
    where: { bookingId: next.id, status: "WAITING" },
    data: { status: "PROMOTED", promotedAt: new Date() },
  });

  // Renumber remaining waiting entries for this slot
  const remaining = waitingForSlot.slice(1);
  for (let idx = 0; idx < remaining.length; idx++) {
    const pos = idx + 1;
    const item = remaining[idx];
    if (item.queuePosition !== pos) {
      await tx.booking.update({
        where: { id: item.id },
        data: { queuePosition: pos },
      });
      await tx.bookingQueue.updateMany({
        where: { bookingId: item.id, status: "WAITING" },
        data: { position: pos },
      });
    }
  }

  return next.id;
}

/**
 * Lazily expires abandoned unpaid temporary guest reservations and promotes any
 * waiting H-practice queue entries atomically. Works reliably across serverless
 * instances without background intervals or in-memory timers.
 */
export async function expireAbandonedGuestReservations(
  client: PrismaClient,
  options?: {
    dateRange?: { startUtc: Date; endUtc: Date };
    bookingCodes?: string[];
    holdMinutes?: number;
  }
): Promise<{ expiredCount: number }> {
  const now = new Date();
  const holdMinutes = options?.holdMinutes ?? (await getGuestHoldMinutes(client));
  const cutoff = new Date(now.getTime() - holdMinutes * 60_000);
  const todayKey = getIstDateKey(now);
  const { endUtc: todayEndUtc } = getIstDayBounds(todayKey);

  const candidates = await client.booking.findMany({
    where: {
      isGuest: true,
      status: { in: ["PENDING", "WAITING"] },
      ...(options?.bookingCodes && options.bookingCodes.length > 0
        ? { bookingCode: { in: options.bookingCodes } }
        : {}),
      ...(options?.dateRange
        ? {
            scheduledDate: {
              gte: options.dateRange.startUtc,
              lt: options.dateRange.endUtc,
            },
          }
        : {}),
      OR: [{ createdAt: { lte: cutoff } }, { scheduledDate: { lt: todayEndUtc } }],
      payments: {
        none: {
          isRefund: false,
          status: { in: ["PENDING", "PAID", "PARTIAL"] },
        },
      },
    },
    select: {
      id: true,
      isGuest: true,
      status: true,
      cancelledReason: true,
      sessionType: true,
      scheduledDate: true,
      startTime: true,
      endTime: true,
      createdAt: true,
    },
    take: 100,
  });

  const expiredCandidates = candidates.filter(
    (b) => computeReservationLifecycle(b, holdMinutes, now).isExpiredUnpaid
  );

  if (expiredCandidates.length === 0) {
    return { expiredCount: 0 };
  }

  const slotLockKeys = expiredCandidates.map(
    (b) => `booking-slot:${getIstDateKey(b.scheduledDate)}:${b.sessionType}`
  );

  let expiredCount = 0;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      expiredCount = await client.$transaction(
        async (tx) => {
          await acquireBookingSlotLocks(tx, slotLockKeys);

          const freshRows = await tx.booking.findMany({
            where: {
              id: { in: expiredCandidates.map((c) => c.id) },
              isGuest: true,
              status: { in: ["PENDING", "WAITING"] },
            },
            include: {
              payments: {
                where: { isRefund: false, status: { in: ["PENDING", "PAID", "PARTIAL"] } },
                select: { status: true, isRefund: true },
              },
            },
          });

          const toExpire = freshRows.filter(
            (b) => computeReservationLifecycle(b, holdMinutes, now).isExpiredUnpaid
          );
          if (toExpire.length === 0) return 0;

          const ids = toExpire.map((b) => b.id);
          await tx.booking.updateMany({
            where: { id: { in: ids } },
            data: {
              status: "CANCELLED",
              cancelledReason: EXPIRED_RESERVATION_REASON,
              queuePosition: null,
            },
          });

          await tx.bookingQueue.updateMany({
            where: { bookingId: { in: ids }, status: "WAITING" },
            data: { status: "EXPIRED" },
          });

          const freedHSlots = new Map<
            string,
            { scheduledDate: Date; startTime: string; endTime: string }
          >();
          for (const b of toExpire) {
            if (b.sessionType === "H_PRACTICE" && b.status === "PENDING") {
              const key = `${getIstDateKey(b.scheduledDate)}_${b.startTime}`;
              if (!freedHSlots.has(key)) {
                freedHSlots.set(key, {
                  scheduledDate: b.scheduledDate,
                  startTime: b.startTime,
                  endTime: b.endTime,
                });
              }
            }
          }

          for (const slot of freedHSlots.values()) {
            await promoteNextInHQueueTx(
              tx,
              slot.scheduledDate,
              slot.startTime,
              slot.endTime
            );
          }

          return toExpire.length;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
      break;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2034" &&
        attempt < 2
      ) {
        continue;
      }
      throw err;
    }
  }

  return { expiredCount };
}
