import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";
import { expireAbandonedGuestReservations } from "@/lib/guest-reservations";
import {
  getAuthoritativePracticeFee,
  getMaxGuestBookingDateKey,
  isWithinGuestBookingWindow,
  parseGuestHoldMinutes,
  STANDARD_SLOTS,
} from "@/lib/guest-schedule";
import {
  getIstDateKey,
  getIstDayBounds,
  getIstNowMinutes,
  isValidCalendarDateKey,
  isValidMonthKey,
  timeToMinutes,
  timesOverlap,
} from "@/lib/timezone";

function nonEmptyOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const dateParam = url.searchParams.get("date")?.trim() ?? "";
    const monthParam = url.searchParams.get("month")?.trim() ?? "";
    const scopeParam = url.searchParams.get("scope")?.trim() ?? "";

    const todayKey = getIstDateKey();
    const maxDateKey = getMaxGuestBookingDateKey(todayKey);

    let dateKey = todayKey;
    if (dateParam) {
      if (!isValidCalendarDateKey(dateParam)) {
        return NextResponse.json({ error: "Invalid date parameter." }, { status: 400 });
      }
      dateKey = dateParam;
    }

    if (monthParam && !isValidMonthKey(monthParam)) {
      return NextResponse.json({ error: "Invalid month parameter." }, { status: 400 });
    }

    const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(dateKey);
    const { startUtc: todayStart } = getIstDayBounds(todayKey);

    let monthBounds: {
      startUtc: Date;
      endUtc: Date;
      year: number;
      month: number;
      daysInMonth: number;
    } | null = null;

    if (monthParam) {
      const [yStr, mStr] = monthParam.split("-");
      const year = Number(yStr);
      const month = Number(mStr);
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const firstKey = `${yStr}-${mStr}-01`;
      const lastKey = `${yStr}-${mStr}-${String(daysInMonth).padStart(2, "0")}`;
      monthBounds = {
        startUtc: getIstDayBounds(firstKey).startUtc,
        endUtc: getIstDayBounds(lastKey).endUtc,
        year,
        month,
        daysInMonth,
      };
    }

    const needMonthOnly = scopeParam === "month" && Boolean(monthBounds);
    const needDayOnly = scopeParam === "day";

    const settingsKeys = needMonthOnly
      ? ["h_practice_capacity", "road_practice_capacity", "guest_reservation_hold_minutes"]
      : needDayOnly
        ? [
            "h_practice_capacity",
            "road_practice_capacity",
            "h_practice_fee",
            "road_practice_fee",
            "guest_reservation_hold_minutes",
          ]
        : [
            "h_practice_capacity",
            "road_practice_capacity",
            "default_registration_fee",
            "h_practice_fee",
            "road_practice_fee",
            "guest_reservation_hold_minutes",
            "school_name",
            "school_location",
            "school_phone",
            "school_address",
            "school_email",
            "school_hours",
            "about_summary",
          ];

    const settings = await prisma.schoolSetting.findMany({
      where: { key: { in: settingsKeys } },
    });
    const settingsMap = new Map(settings.map((s) => [s.key, s.value]));
    const holdMinutes = parseGuestHoldMinutes(settingsMap.get("guest_reservation_hold_minutes"));

    const expiryRange = needMonthOnly && monthBounds
      ? { startUtc: monthBounds.startUtc, endUtc: monthBounds.endUtc }
      : { startUtc: dayStart, endUtc: dayEnd };

    await expireAbandonedGuestReservations(prisma, {
      dateRange: expiryRange,
      holdMinutes,
    });

    const hCapacity = Math.max(1, Number(settingsMap.get("h_practice_capacity") ?? "1") || 1);
    const roadCapacity = Math.max(1, Number(settingsMap.get("road_practice_capacity") ?? "3") || 3);
    const hPracticeFee = getAuthoritativePracticeFee("H_PRACTICE", settingsMap.get("h_practice_fee"));
    const roadPracticeFee = getAuthoritativePracticeFee(
      "ROAD_PRACTICE",
      settingsMap.get("road_practice_fee")
    );
    const nowMinutesIst = getIstNowMinutes();

    if (needMonthOnly && monthBounds) {
      const monthBookings = await prisma.booking.findMany({
        where: {
          scheduledDate: { gte: monthBounds.startUtc, lt: monthBounds.endUtc },
          status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
        },
        select: {
          scheduledDate: true,
          sessionType: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      });

      const monthAvailability = buildMonthAvailability(
        monthBounds,
        monthBookings,
        todayKey,
        maxDateKey,
        nowMinutesIst,
        hCapacity,
        roadCapacity
      );

      return NextResponse.json(
        {
          date: dateKey,
          todayKey,
          maxBookingDateKey: maxDateKey,
          capacities: { H_PRACTICE: hCapacity, ROAD_PRACTICE: roadCapacity },
          fees: { H_PRACTICE: hPracticeFee, ROAD_PRACTICE: roadPracticeFee },
          monthAvailability,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (needDayOnly) {
      const dayBookings = await prisma.booking.findMany({
        where: {
          scheduledDate: { gte: dayStart, lt: dayEnd },
          status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
        },
        select: {
          sessionType: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      });

      const slots = buildDaySlots(
        dateKey,
        todayKey,
        maxDateKey,
        nowMinutesIst,
        dayBookings,
        hCapacity,
        roadCapacity
      );

      return NextResponse.json(
        {
          date: dateKey,
          todayKey,
          maxBookingDateKey: maxDateKey,
          capacities: { H_PRACTICE: hCapacity, ROAD_PRACTICE: roadCapacity },
          fees: { H_PRACTICE: hPracticeFee, ROAD_PRACTICE: roadPracticeFee },
          slots,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const [practiceTypes, dayBookings, monthBookings, upcomingPracticeSessions, instructors, courses] =
      await Promise.all([
        prisma.practiceType.findMany({
          where: { isActive: true, sessionType: { in: ["H_PRACTICE", "ROAD_PRACTICE"] } },
          orderBy: { sessionType: "asc" },
        }),
        prisma.booking.findMany({
          where: {
            scheduledDate: { gte: dayStart, lt: dayEnd },
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
          select: {
            sessionType: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        }),
        monthBounds
          ? prisma.booking.findMany({
              where: {
                scheduledDate: { gte: monthBounds.startUtc, lt: monthBounds.endUtc },
                status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
              },
              select: {
                scheduledDate: true,
                sessionType: true,
                startTime: true,
                endTime: true,
                status: true,
              },
            })
          : Promise.resolve(
              [] as Array<{
                scheduledDate: Date;
                sessionType: string;
                startTime: string;
                endTime: string;
                status: string;
              }>
            ),
        prisma.practiceSession.findMany({
          where: {
            isOperationalDuty: false,
            practiceTypeId: { not: null },
            scheduledDate: { gte: todayStart },
            status: { in: ["CONFIRMED", "PENDING"] },
            practiceType: { sessionType: { in: ["H_PRACTICE", "ROAD_PRACTICE"] } },
          },
          include: {
            practiceType: {
              select: { id: true, code: true, name: true, sessionType: true, defaultDurationMinutes: true },
            },
            instructor: {
              select: { id: true, instructorCode: true, user: { select: { fullName: true } } },
            },
            vehicle: {
              select: { id: true, registrationNumber: true, makeModel: true },
            },
            _count: {
              select: {
                bookings: {
                  where: { status: { in: ["CONFIRMED", "PENDING", "WAITING"] } },
                },
              },
            },
          },
          orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
          take: 30,
        }),
        prisma.instructorProfile.findMany({
          where: { isActive: true, isAvailable: true },
          select: {
            id: true,
            instructorCode: true,
            vehicleCategories: true,
            experienceYears: true,
            user: { select: { fullName: true } },
          },
          orderBy: { instructorCode: "asc" },
        }),
        prisma.course.findMany({
          where: { isActive: true },
          select: {
            id: true,
            code: true,
            name: true,
            vehicleCategory: true,
            durationDays: true,
            hPracticeSessions: true,
            roadPracticeSessions: true,
            feeAmount: true,
          },
          orderBy: { feeAmount: "asc" },
        }),
      ]);

    const slots = buildDaySlots(
      dateKey,
      todayKey,
      maxDateKey,
      nowMinutesIst,
      dayBookings,
      hCapacity,
      roadCapacity
    );

    const monthAvailability = monthBounds
      ? buildMonthAvailability(
          monthBounds,
          monthBookings,
          todayKey,
          maxDateKey,
          nowMinutesIst,
          hCapacity,
          roadCapacity
        )
      : undefined;

    const practiceSessions = upcomingPracticeSessions
      .filter((ps) => ps.practiceType !== null)
      .map((ps) => ({
        id: ps.id,
        sessionCode: ps.sessionCode,
        scheduledDate: ps.scheduledDate,
        startTime: ps.startTime,
        endTime: ps.endTime,
        capacity: ps.capacity,
        bookedCount: ps._count.bookings,
        availableSpots: Math.max(0, ps.capacity - ps._count.bookings),
        practiceType: ps.practiceType!,
        instructor: ps.instructor,
        vehicle: ps.vehicle,
      }));

    return NextResponse.json(
      {
        date: dateKey,
        todayKey,
        maxBookingDateKey: maxDateKey,
        capacities: { H_PRACTICE: hCapacity, ROAD_PRACTICE: roadCapacity },
        fees: { H_PRACTICE: hPracticeFee, ROAD_PRACTICE: roadPracticeFee },
        practiceTypes,
        slots,
        ...(monthAvailability ? { monthAvailability } : {}),
        practiceSessions,
        instructors,
        courses,
        schoolContact: {
          schoolName: nonEmptyOrNull(settingsMap.get("school_name")) ?? "Veena Driving School",
          location: nonEmptyOrNull(settingsMap.get("school_location")) ?? "Changanassery, Kerala, India",
          address: nonEmptyOrNull(settingsMap.get("school_address")),
          phone: nonEmptyOrNull(settingsMap.get("school_phone")),
          email: nonEmptyOrNull(settingsMap.get("school_email")),
          hours: nonEmptyOrNull(settingsMap.get("school_hours")),
          aboutSummary:
            nonEmptyOrNull(settingsMap.get("about_summary")) ??
            "Veena Driving School in Changanassery, Kerala provides structured, safety-first driver training for LMV, Two-Wheeler, and combined licence categories.",
        },
        paymentGateway: getPaymentGatewayStatus(),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("[Guest Slots Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Unable to load practice slots." }, { status: 500 });
  }
}

function buildDaySlots(
  dateKey: string,
  todayKey: string,
  maxDateKey: string,
  nowMinutesIst: number,
  dayBookings: Array<{ sessionType: string; startTime: string; endTime: string; status: string }>,
  hCapacity: number,
  roadCapacity: number
) {
  const outsideWindow = !isWithinGuestBookingWindow(dateKey, todayKey) || dateKey > maxDateKey;
  return STANDARD_SLOTS.map((slot) => {
    const hActive = dayBookings.filter(
      (b) =>
        b.sessionType === "H_PRACTICE" &&
        (b.status === "CONFIRMED" || b.status === "PENDING") &&
        timesOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
    ).length;
    const hWaiting = dayBookings.filter(
      (b) =>
        b.sessionType === "H_PRACTICE" &&
        b.status === "WAITING" &&
        timesOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
    ).length;
    const rActive = dayBookings.filter(
      (b) =>
        b.sessionType === "ROAD_PRACTICE" &&
        (b.status === "CONFIRMED" || b.status === "PENDING") &&
        timesOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
    ).length;

    const isPast =
      outsideWindow ||
      dateKey < todayKey ||
      (dateKey === todayKey && timeToMinutes(slot.startTime) <= nowMinutesIst);

    return {
      startTime: slot.startTime,
      endTime: slot.endTime,
      isPast,
      hPractice: {
        capacity: hCapacity,
        bookedCount: hActive,
        availableSpots: Math.max(0, hCapacity - hActive),
        waitingCount: hWaiting,
        occupied: hActive >= hCapacity,
      },
      roadPractice: {
        capacity: roadCapacity,
        bookedCount: rActive,
        availableSpots: Math.max(0, roadCapacity - rActive),
        occupied: rActive >= roadCapacity,
      },
    };
  });
}

function buildMonthAvailability(
  monthBounds: { year: number; month: number; daysInMonth: number },
  monthBookings: Array<{
    scheduledDate: Date;
    sessionType: string;
    startTime: string;
    endTime: string;
    status: string;
  }>,
  todayKey: string,
  maxDateKey: string,
  nowMinutesIst: number,
  hCapacity: number,
  roadCapacity: number
) {
  const result: Record<
    string,
    {
      hOpenSlots: number;
      hQueueSlots: number;
      roadOpenSlots: number;
      totalFutureSlots: number;
    }
  > = {};

  const byDay = new Map<string, typeof monthBookings>();
  for (const b of monthBookings) {
    const k = getIstDateKey(b.scheduledDate);
    const list = byDay.get(k);
    if (list) list.push(b);
    else byDay.set(k, [b]);
  }

  const mm = String(monthBounds.month).padStart(2, "0");
  for (let day = 1; day <= monthBounds.daysInMonth; day++) {
    const k = `${monthBounds.year}-${mm}-${String(day).padStart(2, "0")}`;
    if (k < todayKey || k > maxDateKey) {
      result[k] = {
        hOpenSlots: 0,
        hQueueSlots: 0,
        roadOpenSlots: 0,
        totalFutureSlots: 0,
      };
      continue;
    }

    const list = byDay.get(k) ?? [];
    let hOpenSlots = 0;
    let hQueueSlots = 0;
    let roadOpenSlots = 0;
    let totalFutureSlots = 0;

    for (const slot of STANDARD_SLOTS) {
      const isPast = k === todayKey && timeToMinutes(slot.startTime) <= nowMinutesIst;
      if (isPast) continue;
      totalFutureSlots += 1;

      const hActive = list.filter(
        (b) =>
          b.sessionType === "H_PRACTICE" &&
          (b.status === "CONFIRMED" || b.status === "PENDING") &&
          timesOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
      ).length;
      if (hActive < hCapacity) hOpenSlots += 1;
      else hQueueSlots += 1;

      const rActive = list.filter(
        (b) =>
          b.sessionType === "ROAD_PRACTICE" &&
          (b.status === "CONFIRMED" || b.status === "PENDING") &&
          timesOverlap(slot.startTime, slot.endTime, b.startTime, b.endTime)
      ).length;
      if (rActive < roadCapacity) roadOpenSlots += 1;
    }

    result[k] = {
      hOpenSlots,
      hQueueSlots,
      roadOpenSlots,
      totalFutureSlots,
    };
  }

  return result;
}
