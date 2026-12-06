import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireRole(["ADMIN"]);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const [
      studentStatusGroups,
      instructorAvailGroups,
      vehicleRows,
      todayBookingStatusGroups,
      totalCompletedSessions,
      waitingHPracticeStudents,
      paymentSumsByRefund,
      pendingPaymentsCount,
      outstandingSummary,
      instructorsListRaw,
      recentRegistrationsRaw,
      recentActivitiesRaw,
      recentNotifications,
      unreadNotificationsCount,
      upcomingSessionsRaw,
      hPracticeSetting,
    ] = await Promise.all([
      prisma.studentProfile.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.instructorProfile.groupBy({
        by: ["isAvailable"],
        where: { isActive: true },
        _count: { _all: true },
      }),
      prisma.vehicle.findMany({
        where: { isActive: true },
        select: { status: true, assignedInstructorId: true },
      }),
      prisma.booking.groupBy({
        by: ["status"],
        where: { scheduledDate: { gte: todayStart, lt: todayEnd } },
        _count: { _all: true },
      }),
      prisma.booking.count({ where: { status: "COMPLETED" } }),
      prisma.booking.count({
        where: {
          sessionType: "H_PRACTICE",
          status: "WAITING",
        },
      }),
      prisma.paymentRecord.groupBy({
        by: ["isRefund"],
        _sum: { amountPaid: true },
      }),
      prisma.paymentRecord.count({
        where: { status: { in: ["PENDING", "PARTIAL"] } },
      }),
      prisma.$queryRaw<Array<{ outstanding_amount: bigint | number | null; outstanding_count: bigint | number | null }>>`
        WITH student_ledger AS (
          SELECT
            sp.id,
            COALESCE(
              c."feeAmount",
              (SELECT pr."totalCourseFee" FROM "PaymentRecord" pr WHERE pr."studentId" = sp.id ORDER BY pr."paymentDate" DESC LIMIT 1),
              0
            ) AS fee,
            COALESCE(
              (SELECT SUM(CASE WHEN pr."isRefund" THEN -pr."amountPaid" ELSE pr."amountPaid" END) FROM "PaymentRecord" pr WHERE pr."studentId" = sp.id),
              0
            ) AS net_paid,
            COALESCE(
              (SELECT SUM(dr."discountAmount") FROM "DiscountRecord" dr WHERE dr."studentId" = sp.id),
              0
            ) AS total_discount
          FROM "StudentProfile" sp
          LEFT JOIN "Course" c ON c.id = sp."courseId"
          WHERE sp.status <> 'REJECTED'
        )
        SELECT
          COALESCE(SUM(GREATEST(0, fee - net_paid - total_discount)), 0) AS outstanding_amount,
          COUNT(*) FILTER (WHERE fee > 0 AND (fee - net_paid - total_discount) > 0) AS outstanding_count
        FROM student_ledger
        WHERE fee > 0
      `,
      prisma.$queryRaw<
        Array<{
          id: string;
          instructorCode: string;
          isAvailable: boolean;
          vehicleCategories: string[];
          fullName: string;
          todaySessionsCount: bigint | number;
        }>
      >`
        SELECT
          ip.id,
          ip."instructorCode",
          ip."isAvailable",
          ip."vehicleCategories"::text[] AS "vehicleCategories",
          u."fullName",
          (
            SELECT COUNT(*)
            FROM "Booking" b
            WHERE b."instructorId" = ip.id
              AND b."scheduledDate" >= ${todayStart}
              AND b."scheduledDate" < ${todayEnd}
              AND b.status IN ('PENDING', 'CONFIRMED', 'WAITING')
          ) AS "todaySessionsCount"
        FROM "InstructorProfile" ip
        INNER JOIN "User" u ON u.id = ip."userId"
        WHERE ip."isActive" = true
        ORDER BY u."fullName" ASC
        LIMIT 8
      `,
      prisma.$queryRaw<
        Array<{
          id: string;
          studentCode: string;
          status: string;
          registrationDate: Date;
          fullName: string;
          email: string;
          phone: string;
          courseName: string | null;
        }>
      >`
        SELECT
          sp.id,
          sp."studentCode",
          sp.status::text AS status,
          sp."registrationDate",
          u."fullName",
          u.email,
          u.phone,
          c.name AS "courseName"
        FROM "StudentProfile" sp
        INNER JOIN "User" u ON u.id = sp."userId"
        LEFT JOIN "Course" c ON c.id = sp."courseId"
        ORDER BY sp."registrationDate" DESC
        LIMIT 5
      `,
      prisma.$queryRaw<
        Array<{
          id: string;
          action: string;
          entityType: string;
          createdAt: Date;
          actorFullName: string;
          actorRole: string;
        }>
      >`
        SELECT
          al.id,
          al.action,
          al."entityType",
          al."createdAt",
          u."fullName" AS "actorFullName",
          u.role::text AS "actorRole"
        FROM "AuditLog" al
        INNER JOIN "User" u ON u.id = al."actorId"
        ORDER BY al."createdAt" DESC
        LIMIT 6
      `,
      prisma.notification.findMany({
        where: { userId: session.userId },
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          message: true,
          type: true,
          isRead: true,
          linkUrl: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId: session.userId, isRead: false },
      }),
      prisma.$queryRaw<
        Array<{
          id: string;
          bookingCode: string;
          sessionType: string;
          startTime: string;
          endTime: string;
          status: string;
          dailyStatus: string;
          queuePosition: number | null;
          guestName: string | null;
          studentFullName: string | null;
          instructorFullName: string;
          vehicleRegistrationNumber: string | null;
        }>
      >`
        SELECT
          b.id,
          b."bookingCode",
          b."sessionType"::text AS "sessionType",
          b."startTime",
          b."endTime",
          b.status::text AS status,
          b."dailyStatus"::text AS "dailyStatus",
          b."queuePosition",
          b."guestName",
          su."fullName" AS "studentFullName",
          iu."fullName" AS "instructorFullName",
          v."registrationNumber" AS "vehicleRegistrationNumber"
        FROM "Booking" b
        LEFT JOIN "StudentProfile" sp ON sp.id = b."studentId"
        LEFT JOIN "User" su ON su.id = sp."userId"
        INNER JOIN "InstructorProfile" ip ON ip.id = b."instructorId"
        INNER JOIN "User" iu ON iu.id = ip."userId"
        LEFT JOIN "Vehicle" v ON v.id = b."vehicleId"
        WHERE b."scheduledDate" >= ${todayStart}
          AND b.status IN ('CONFIRMED', 'WAITING', 'PENDING')
        ORDER BY b."scheduledDate" ASC, b."startTime" ASC
        LIMIT 6
      `,
      prisma.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
    ]);

    const recentRegistrations = recentRegistrationsRaw.map((r) => ({
      id: r.id,
      studentCode: r.studentCode,
      status: r.status,
      registrationDate: r.registrationDate,
      user: { fullName: r.fullName, email: r.email, phone: r.phone },
      course: r.courseName ? { name: r.courseName } : null,
    }));

    const recentActivities = recentActivitiesRaw.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      createdAt: a.createdAt,
      actor: { fullName: a.actorFullName, role: a.actorRole },
    }));

    const upcomingSessions = upcomingSessionsRaw.map((s) => ({
      id: s.id,
      bookingCode: s.bookingCode,
      sessionType: s.sessionType,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
      dailyStatus: s.dailyStatus,
      queuePosition: s.queuePosition,
      student: { user: { fullName: s.studentFullName ?? s.guestName ?? "Guest Visitor" } },
      instructor: { user: { fullName: s.instructorFullName } },
      vehicle: s.vehicleRegistrationNumber
        ? { registrationNumber: s.vehicleRegistrationNumber }
        : null,
    }));

    const studentCountByStatus = new Map<string, number>();
    let totalStudents = 0;
    for (const g of studentStatusGroups) {
      studentCountByStatus.set(g.status, g._count._all);
      totalStudents += g._count._all;
    }
    const pendingApprovals = studentCountByStatus.get("PENDING") ?? 0;
    const approvedStudents = studentCountByStatus.get("APPROVED") ?? 0;
    const activeStudents = studentCountByStatus.get("ACTIVE") ?? 0;

    let totalInstructors = 0;
    let availableInstructorsCount = 0;
    for (const g of instructorAvailGroups) {
      totalInstructors += g._count._all;
      if (g.isAvailable) availableInstructorsCount += g._count._all;
    }

    const totalVehicles = vehicleRows.length;
    const availableVehicles = vehicleRows.filter((v) => v.status === "AVAILABLE").length;
    const assignedVehicles = vehicleRows.filter(
      (v) => v.status === "ASSIGNED" || v.status === "IN_TRAINING" || v.assignedInstructorId !== null
    ).length;

    let todayScheduledSessions = 0;
    let todayCompletedSessions = 0;
    for (const g of todayBookingStatusGroups) {
      if (g.status === "PENDING" || g.status === "CONFIRMED" || g.status === "WAITING") {
        todayScheduledSessions += g._count._all;
      } else if (g.status === "COMPLETED") {
        todayCompletedSessions += g._count._all;
      }
    }

    let totalRevenue = 0;
    for (const p of paymentSumsByRefund) {
      const amt = p._sum.amountPaid ?? 0;
      totalRevenue += p.isRefund ? -amt : amt;
    }

    const outstandingPaymentsAmount = Number(outstandingSummary[0]?.outstanding_amount ?? 0);
    const outstandingStudentsCount = Number(outstandingSummary[0]?.outstanding_count ?? 0);

    const instructorAvailability = instructorsListRaw.map((inst) => ({
      id: inst.id,
      instructorCode: inst.instructorCode,
      fullName: inst.fullName,
      isAvailable: inst.isAvailable,
      vehicleCategories: inst.vehicleCategories,
      todaySessionsCount: Number(inst.todaySessionsCount ?? 0),
    }));

    return NextResponse.json({
      stats: {
        totalStudents,
        pendingApprovals,
        approvedStudents,
        activeStudents,
        totalInstructors,
        availableInstructors: availableInstructorsCount,
        totalVehicles,
        availableVehicles,
        assignedVehicles,
        todayScheduledSessions,
        todayCompletedSessions,
        totalCompletedSessions,
        waitingHPracticeStudents,
        pendingPaymentsCount,
        outstandingPaymentsAmount,
        outstandingStudentsCount,
        totalRevenue,
        unreadNotificationsCount,
        hPracticeCapacity: Number(hPracticeSetting?.value ?? "1"),
      },
      instructorAvailability,
      recentRegistrations,
      recentActivities,
      recentNotifications,
      upcomingSessions,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
