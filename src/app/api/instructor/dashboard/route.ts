import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    if (!session.instructorProfile?.id) {
      return NextResponse.json({ error: "Instructor profile not found" }, { status: 404 });
    }

    const url = new URL(req.url);
    const isSummary = url.searchParams.get("scope") === "summary";
    const instructorId = session.instructorProfile.id;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);
    const recentWindowStart = new Date(todayStart);
    recentWindowStart.setDate(recentWindowStart.getDate() - 30);

    const [
      instructorCore,
      studentsList,
      assignedStudentsCount,
      bookingRows,
      attendanceGroups,
      reviewsList,
      notifications,
      unreadNotificationsCount,
      hCapSetting,
      todayHBookings,
    ] = await Promise.all([
      prisma.instructorProfile.findUnique({
        where: { id: instructorId },
        include: {
          user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
          vehicles: true,
        },
      }),
      isSummary
        ? Promise.resolve([])
        : prisma.studentProfile.findMany({
            where: { assignedInstructorId: instructorId },
            select: {
              id: true,
              studentCode: true,
              status: true,
              user: { select: { fullName: true, phone: true, email: true } },
              course: { select: { id: true, name: true } },
            },
          }),
      isSummary
        ? prisma.studentProfile.count({ where: { assignedInstructorId: instructorId } })
        : Promise.resolve(0),
      prisma.$queryRaw<
        Array<{
          id: string;
          bookingCode: string;
          sessionType: string;
          scheduledDate: Date;
          startTime: string;
          endTime: string;
          status: string;
          dailyStatus: string;
          queuePosition: number | null;
          guestName: string | null;
          studentId: string | null;
          studentCode: string | null;
          studentFullName: string | null;
          studentPhone: string | null;
          vehicleId: string | null;
          vehicleRegistrationNumber: string | null;
          vehicleMakeModel: string | null;
          vehicleStatus: string | null;
          attendanceId: string | null;
          attendanceStatus: string | null;
        }>
      >`
        SELECT
          b.id,
          b."bookingCode",
          b."sessionType"::text AS "sessionType",
          b."scheduledDate",
          b."startTime",
          b."endTime",
          b.status::text AS status,
          b."dailyStatus"::text AS "dailyStatus",
          b."queuePosition",
          b."guestName",
          sp.id AS "studentId",
          sp."studentCode",
          su."fullName" AS "studentFullName",
          su.phone AS "studentPhone",
          v.id AS "vehicleId",
          v."registrationNumber" AS "vehicleRegistrationNumber",
          v."makeModel" AS "vehicleMakeModel",
          v.status::text AS "vehicleStatus",
          ar.id AS "attendanceId",
          ar.status::text AS "attendanceStatus"
        FROM "Booking" b
        LEFT JOIN "StudentProfile" sp ON sp.id = b."studentId"
        LEFT JOIN "User" su ON su.id = sp."userId"
        LEFT JOIN "Vehicle" v ON v.id = b."vehicleId"
        LEFT JOIN "AttendanceRecord" ar ON ar."bookingId" = b.id
        WHERE b."instructorId" = ${instructorId}
          AND b."scheduledDate" >= ${recentWindowStart}
        ORDER BY b."scheduledDate" ASC, b."startTime" ASC
        LIMIT 100
      `,
      prisma.attendanceRecord.groupBy({
        by: ["status"],
        where: { instructorId },
        _count: { _all: true },
      }),
      isSummary
        ? Promise.resolve([])
        : prisma.instructorReview.findMany({
            where: { instructorId, isModerated: false },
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
      prisma.$queryRaw<
        Array<{
          id: string;
          bookingCode: string;
          instructorId: string;
          startTime: string;
          endTime: string;
          status: string;
          dailyStatus: string;
          queuePosition: number | null;
          guestName: string | null;
          studentCode: string | null;
          studentFullName: string | null;
        }>
      >`
        SELECT
          b.id,
          b."bookingCode",
          b."instructorId",
          b."startTime",
          b."endTime",
          b.status::text AS status,
          b."dailyStatus"::text AS "dailyStatus",
          b."queuePosition",
          b."guestName",
          sp."studentCode",
          su."fullName" AS "studentFullName"
        FROM "Booking" b
        LEFT JOIN "StudentProfile" sp ON sp.id = b."studentId"
        LEFT JOIN "User" su ON su.id = sp."userId"
        WHERE b."sessionType" = 'H_PRACTICE'
          AND b."scheduledDate" >= ${todayStart}
          AND b."scheduledDate" < ${todayEnd}
          AND b.status IN ('CONFIRMED', 'PENDING', 'WAITING')
        ORDER BY b."queuePosition" ASC NULLS LAST, b."startTime" ASC
      `,
    ]);

    if (!instructorCore) {
      return NextResponse.json({ error: "Instructor profile not found" }, { status: 404 });
    }

    const bookings = bookingRows.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      sessionType: b.sessionType,
      scheduledDate: b.scheduledDate,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      dailyStatus: b.dailyStatus,
      queuePosition: b.queuePosition,
      guestName: b.guestName,
      student: b.studentId
        ? {
            id: b.studentId,
            studentCode: b.studentCode ?? "",
            user: {
              fullName: b.studentFullName ?? "",
              phone: b.studentPhone ?? "",
            },
          }
        : null,
      vehicle: b.vehicleId
        ? {
            id: b.vehicleId,
            registrationNumber: b.vehicleRegistrationNumber ?? "",
            makeModel: b.vehicleMakeModel ?? "",
            status: b.vehicleStatus ?? "AVAILABLE",
          }
        : null,
      attendance: b.attendanceId
        ? {
            id: b.attendanceId,
            status: b.attendanceStatus ?? "PRESENT",
          }
        : null,
    }));

    const instructor = {
      ...instructorCore,
      students: studentsList,
      bookings,
      reviews: reviewsList,
    };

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

    const attMap = new Map(attendanceGroups.map((g) => [g.status, g._count._all]));
    const presentCount = attMap.get("PRESENT") ?? 0;
    const lateCount = attMap.get("LATE") ?? 0;
    const absentCount = attMap.get("ABSENT") ?? 0;
    const attendanceSummary = {
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      total: presentCount + lateCount + absentCount,
    };

    const normalizedTodayHBookings = todayHBookings.map((b) => ({
      ...b,
      student: b.studentCode
        ? { studentCode: b.studentCode, user: { fullName: b.studentFullName ?? "" } }
        : null,
    }));

    const hPracticeCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
    const activeHOnTrack = normalizedTodayHBookings.filter(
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
    const waitingHQueue = normalizedTodayHBookings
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
        totalAssignedStudents: isSummary ? assignedStudentsCount : instructor.students.length,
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
