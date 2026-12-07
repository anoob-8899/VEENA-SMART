import { NextResponse } from "next/server";
import { prisma, withDbRetry } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { getIstDayBounds } from "@/lib/timezone";

export async function GET(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    if (!session.instructorProfile?.id) {
      return NextResponse.json({ error: "Instructor profile not found" }, { status: 404 });
    }

    const url = new URL(req.url);
    const isSummary = url.searchParams.get("scope") === "summary";
    const instructorId = session.instructorProfile.id;
    const { startUtc: todayStart, endUtc: todayEnd } = getIstDayBounds();

    // Fast path for the simplified Instructor Dashboard:
    // avoids attendance, notification, and H-track queries completely.
    if (isSummary) {
      const [
        instructorCore,
        totalAssignedStudents,
        todayBookings,
        todayDuties,
        upcomingBookingsCount,
        upcomingDutiesCount,
      ] = await withDbRetry(
        () =>
          Promise.all([
        prisma.instructorProfile.findUnique({
          where: { id: instructorId },
          select: {
            id: true,
            instructorCode: true,
            isAvailable: true,
            canEditProfile: true,
            user: { select: { fullName: true } },
            vehicles: {
              where: { isActive: true },
              select: { registrationNumber: true, makeModel: true, status: true },
            },
          },
        }),
        prisma.studentProfile.count({
          where: { assignedInstructorId: instructorId },
        }),
        prisma.booking.findMany({
          where: {
            instructorId,
            scheduledDate: { gte: todayStart, lt: todayEnd },
            status: { not: "CANCELLED" },
          },
          select: {
            id: true,
            studentId: true,
            status: true,
            dailyStatus: true,
          },
        }),
        prisma.practiceSession.findMany({
          where: {
            instructorId,
            isOperationalDuty: true,
            scheduledDate: { gte: todayStart, lt: todayEnd },
            taskStatus: { not: "CANCELLED" },
          },
          select: {
            id: true,
            taskStatus: true,
            dutyStudents: { select: { studentId: true } },
          },
        }),
        prisma.booking.count({
          where: {
            instructorId,
            scheduledDate: { gte: todayStart },
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
        }),
        prisma.practiceSession.count({
          where: {
            instructorId,
            isOperationalDuty: true,
            scheduledDate: { gte: todayStart },
            taskStatus: { in: ["SCHEDULED", "IN_PROGRESS"] },
          },
        }),
      ]),
        { maxRetries: 2, baseDelayMs: 150, label: "instructorDashboard.summary" }
      );

      if (!instructorCore) {
        return NextResponse.json({ error: "Instructor profile not found" }, { status: 404 });
      }

      const todayStudentIds = new Set<string>();
      for (const b of todayBookings) {
        todayStudentIds.add(b.studentId ?? `guest:${b.id}`);
      }
      for (const d of todayDuties) {
        for (const ds of d.dutyStudents) {
          todayStudentIds.add(ds.studentId);
        }
      }

      const completedBookingsCount = todayBookings.filter(
        (b) =>
          (b.status === "COMPLETED" || b.dailyStatus === "COMPLETED") &&
          b.dailyStatus !== "POSTPONED"
      ).length;
      const completedDutiesCount = todayDuties.filter(
        (d) => d.taskStatus === "COMPLETED"
      ).length;

      return NextResponse.json({
        instructor: instructorCore,
        metrics: {
          totalAssignedStudents,
          todayAssignedStudents: todayStudentIds.size,
          todayTotalCount: todayBookings.length + todayDuties.length,
          completedTodayCount: completedBookingsCount + completedDutiesCount,
          upcomingSessionsCount: upcomingBookingsCount + upcomingDutiesCount,
        },
      });
    }

    // Full payload used by Instructor Profile pages
    const recentWindowStart = new Date(todayStart);
    recentWindowStart.setDate(recentWindowStart.getDate() - 30);

    const [instructorCore, studentsList, bookingRows, reviewsList] = await Promise.all([
      prisma.instructorProfile.findUnique({
        where: { id: instructorId },
        include: {
          user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
          vehicles: true,
        },
      }),
      prisma.studentProfile.findMany({
        where: { assignedInstructorId: instructorId },
        select: {
          id: true,
          studentCode: true,
          status: true,
          user: { select: { fullName: true, phone: true, email: true } },
          course: { select: { id: true, name: true } },
        },
      }),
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
          v.status::text AS "vehicleStatus"
        FROM "Booking" b
        LEFT JOIN "StudentProfile" sp ON sp.id = b."studentId"
        LEFT JOIN "User" su ON su.id = sp."userId"
        LEFT JOIN "Vehicle" v ON v.id = b."vehicleId"
        WHERE b."instructorId" = ${instructorId}
          AND b."scheduledDate" >= ${recentWindowStart}
        ORDER BY b."scheduledDate" ASC, b."startTime" ASC
        LIMIT 100
      `,
      prisma.instructorReview.findMany({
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
    }));

    return NextResponse.json({
      instructor: {
        ...instructorCore,
        students: studentsList,
        bookings,
        reviews: reviewsList,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
