import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireRole(["INSTRUCTOR"]);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);
    const recentWindowStart = new Date(todayStart);
    recentWindowStart.setDate(recentWindowStart.getDate() - 30);

    const [instructor, notifications, unreadNotificationsCount, hCapSetting, todayHBookings] =
      await Promise.all([
        prisma.instructorProfile.findUnique({
          where: { userId: session.userId },
          include: {
            user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
            vehicles: true,
            students: {
              select: {
                id: true,
                studentCode: true,
                status: true,
                user: { select: { fullName: true, phone: true, email: true } },
                course: { select: { id: true, name: true } },
              },
            },
            bookings: {
              where: { scheduledDate: { gte: recentWindowStart } },
              orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
              take: 100,
              include: {
                student: {
                  select: {
                    id: true,
                    studentCode: true,
                    user: { select: { fullName: true, phone: true } },
                  },
                },
                vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
                attendance: { select: { id: true, status: true } },
              },
            },
            attendanceRecords: { orderBy: { date: "desc" }, take: 30 },
            reviews: {
              where: { isModerated: false },
              take: 20,
              include: {
                student: {
                  select: {
                    id: true,
                    studentCode: true,
                    user: { select: { fullName: true } },
                  },
                },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        }),
        prisma.notification.findMany({
          where: { userId: session.userId },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
        prisma.notification.count({
          where: { userId: session.userId, isRead: false },
        }),
        prisma.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
        prisma.booking.findMany({
          where: {
            sessionType: "H_PRACTICE",
            scheduledDate: { gte: todayStart, lt: todayEnd },
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
          orderBy: [{ queuePosition: "asc" }, { startTime: "asc" }],
          select: {
            id: true,
            bookingCode: true,
            instructorId: true,
            startTime: true,
            endTime: true,
            status: true,
            dailyStatus: true,
            queuePosition: true,
            student: { select: { studentCode: true, user: { select: { fullName: true } } } },
          },
        }),
      ]);

    if (!instructor) {
      return NextResponse.json({ error: "Instructor profile not found" }, { status: 404 });
    }

    const todayBookings = instructor.bookings.filter((b) => {
      const d = new Date(b.scheduledDate);
      return d >= todayStart && d < todayEnd && b.status !== "CANCELLED";
    });
    const todayAssignedStudentsCount = new Set(
      todayBookings.map((b) => b.student?.id ?? `guest:${b.id}`)
    ).size;
    const completedTodayCount = todayBookings.filter(
      (b) => b.status === "COMPLETED" || b.dailyStatus === "COMPLETED"
    ).length;
    const practisingCount = todayBookings.filter((b) => b.dailyStatus === "PRACTISING").length;
    const waitingCount = todayBookings.filter(
      (b) => b.dailyStatus === "WAITING" || b.status === "WAITING"
    ).length;

    const upcomingBookings = instructor.bookings.filter(
      (b) =>
        new Date(b.scheduledDate) >= todayStart &&
        ["CONFIRMED", "PENDING", "WAITING"].includes(b.status)
    );
    const nextSession =
      upcomingBookings.find((b) => b.status === "CONFIRMED" || b.status === "PENDING") ??
      upcomingBookings[0] ??
      null;

    const attendanceSummary = {
      present: instructor.attendanceRecords.filter((a) => a.status === "PRESENT").length,
      late: instructor.attendanceRecords.filter((a) => a.status === "LATE").length,
      absent: instructor.attendanceRecords.filter((a) => a.status === "ABSENT").length,
      total: instructor.attendanceRecords.length,
    };

    const hPracticeCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
    const activeHOnTrack = todayHBookings.filter(
      (b) =>
        (b.status === "CONFIRMED" || b.status === "PENDING") &&
        b.dailyStatus !== "POSTPONED"
    );
    const rawPractisingH = activeHOnTrack.find((b) => b.dailyStatus === "PRACTISING") ?? null;
    const normalizeBooking = <
      T extends { student: { id?: string; studentCode: string; user: { fullName: string } } | null; guestName?: string | null }
    >(
      b: T
    ) => ({
      ...b,
      student: b.student ?? {
        id: "",
        studentCode: "GUEST",
        user: { fullName: b.guestName ?? "Guest Visitor" },
      },
    });
    const practisingH = rawPractisingH
      ? {
          ...rawPractisingH,
          student:
            rawPractisingH.instructorId === instructor.id
              ? normalizeBooking(rawPractisingH).student
              : {
                  studentCode: "RESERVED",
                  user: { fullName: "Another Instructor's Student" },
                },
        }
      : null;
    const waitingHQueue = todayHBookings
      .filter((b) => b.status === "WAITING")
      .map((b) => ({
        ...b,
        isOwnedByInstructor: b.instructorId === instructor.id,
        student:
          b.instructorId === instructor.id
            ? normalizeBooking(b).student
            : {
                studentCode: "RESERVED",
                user: { fullName: "Another Instructor's Student" },
              },
      }));

    return NextResponse.json({
      instructor,
      notifications,
      unreadNotificationsCount,
      metrics: {
        totalAssignedStudents: instructor.students.length,
        todayAssignedStudents: todayAssignedStudentsCount,
        upcomingSessionsCount: upcomingBookings.length,
        completedTodayCount,
        practisingCount,
        waitingCount,
        attendanceSummary,
      },
      nextSession: nextSession ? normalizeBooking(nextSession) : null,
      todayBookings: todayBookings.map(normalizeBooking),
      hPractice: {
        capacity: hPracticeCapacity,
        trackOccupied: activeHOnTrack.length >= hPracticeCapacity,
        currentPractising: practisingH,
        waitingQueue: waitingHQueue,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
