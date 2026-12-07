import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";

const STANDARD_SLOTS = [
  { startTime: "07:00", endTime: "07:45" },
  { startTime: "08:00", endTime: "08:45" },
  { startTime: "09:00", endTime: "09:45" },
  { startTime: "10:00", endTime: "10:45" },
  { startTime: "15:00", endTime: "15:45" },
  { startTime: "16:00", endTime: "16:45" },
  { startTime: "17:00", endTime: "17:45" },
];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const dateParam = url.searchParams.get("date");

    const selectedDate = dateParam ? new Date(dateParam) : new Date();
    if (Number.isNaN(selectedDate.getTime())) {
      return NextResponse.json({ error: "Invalid date parameter." }, { status: 400 });
    }
    selectedDate.setHours(0, 0, 0, 0);
    const nextDay = new Date(selectedDate);
    nextDay.setDate(nextDay.getDate() + 1);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [settings, practiceTypes, dayBookings, upcomingPracticeSessions, instructors, courses] =
      await Promise.all([
        prisma.schoolSetting.findMany({
          where: {
            key: {
              in: [
                "h_practice_capacity",
                "road_practice_capacity",
                "default_registration_fee",
                "h_practice_fee",
                "road_practice_fee",
                "school_phone",
                "school_address",
              ],
            },
          },
        }),
        prisma.practiceType.findMany({
          where: { isActive: true, sessionType: { in: ["H_PRACTICE", "ROAD_PRACTICE"] } },
          orderBy: { sessionType: "asc" },
        }),
        prisma.booking.findMany({
          where: {
            scheduledDate: { gte: selectedDate, lt: nextDay },
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
          select: {
            sessionType: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        }),
        prisma.practiceSession.findMany({
          where: {
            isOperationalDuty: false,
            practiceTypeId: { not: null },
            scheduledDate: { gte: today },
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

    const settingsMap = new Map(settings.map((s) => [s.key, s.value]));
    const hCapacity = Math.max(1, Number(settingsMap.get("h_practice_capacity") ?? "1"));
    const roadCapacity = Math.max(1, Number(settingsMap.get("road_practice_capacity") ?? "3"));
    const hPracticeFee = Math.max(100, Number(settingsMap.get("h_practice_fee") ?? "500"));
    const roadPracticeFee = Math.max(100, Number(settingsMap.get("road_practice_fee") ?? "600"));

    const slots = STANDARD_SLOTS.map((slot) => {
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

      return {
        startTime: slot.startTime,
        endTime: slot.endTime,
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

    return NextResponse.json({
      date: selectedDate.toISOString().slice(0, 10),
      capacities: { H_PRACTICE: hCapacity, ROAD_PRACTICE: roadCapacity },
      fees: { H_PRACTICE: hPracticeFee, ROAD_PRACTICE: roadPracticeFee },
      practiceTypes,
      slots,
      practiceSessions,
      instructors,
      courses,
      paymentGateway: getPaymentGatewayStatus(),
    });
  } catch (err) {
    console.error("[Guest Slots Error]", err);
    return NextResponse.json({ error: "Unable to load practice slots." }, { status: 500 });
  }
}
