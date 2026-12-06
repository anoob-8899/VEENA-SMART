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

    // Batch queries into small groups to stay well within PostgreSQL connection pool limits
    const [
      totalStudents,
      pendingApprovals,
      approvedStudents,
      activeStudents,
      totalInstructors,
      availableInstructorsCount,
    ] = await Promise.all([
      prisma.studentProfile.count(),
      prisma.studentProfile.count({ where: { status: "PENDING" } }),
      prisma.studentProfile.count({ where: { status: "APPROVED" } }),
      prisma.studentProfile.count({ where: { status: "ACTIVE" } }),
      prisma.instructorProfile.count({ where: { isActive: true } }),
      prisma.instructorProfile.count({ where: { isActive: true, isAvailable: true } }),
    ]);

    const [
      instructorsList,
      totalVehicles,
      availableVehicles,
      assignedVehicles,
      todayScheduledSessions,
      todayCompletedSessions,
    ] = await Promise.all([
      prisma.instructorProfile.findMany({
        where: { isActive: true },
        orderBy: { user: { fullName: "asc" } },
        take: 8,
        select: {
          id: true,
          instructorCode: true,
          isAvailable: true,
          vehicleCategories: true,
          user: { select: { fullName: true } },
          bookings: {
            where: {
              scheduledDate: { gte: todayStart, lt: todayEnd },
              status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
            },
            select: { id: true },
          },
        },
      }),
      prisma.vehicle.count({ where: { isActive: true } }),
      prisma.vehicle.count({ where: { status: "AVAILABLE", isActive: true } }),
      prisma.vehicle.count({
        where: {
          isActive: true,
          OR: [
            { status: { in: ["ASSIGNED", "IN_TRAINING"] } },
            { assignedInstructorId: { not: null } },
          ],
        },
      }),
      prisma.booking.count({
        where: {
          scheduledDate: { gte: todayStart, lt: todayEnd },
          status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
        },
      }),
      prisma.booking.count({
        where: {
          scheduledDate: { gte: todayStart, lt: todayEnd },
          status: "COMPLETED",
        },
      }),
    ]);

    const [
      totalCompletedSessions,
      waitingHPracticeStudents,
      payments,
      studentsWithLedger,
      recentRegistrations,
    ] = await Promise.all([
      prisma.booking.count({ where: { status: "COMPLETED" } }),
      prisma.booking.count({
        where: {
          sessionType: "H_PRACTICE",
          status: "WAITING",
        },
      }),
      prisma.paymentRecord.findMany({
        select: { amountPaid: true, totalCourseFee: true, isRefund: true, status: true },
      }),
      prisma.studentProfile.findMany({
        where: { status: { not: "REJECTED" } },
        select: {
          id: true,
          course: { select: { feeAmount: true } },
          payments: {
            select: { amountPaid: true, isRefund: true, totalCourseFee: true },
            orderBy: { paymentDate: "desc" },
          },
          discounts: { select: { discountAmount: true } },
        },
      }),
      prisma.studentProfile.findMany({
        take: 5,
        orderBy: { registrationDate: "desc" },
        include: {
          user: { select: { fullName: true, email: true, phone: true } },
          course: { select: { name: true } },
        },
      }),
    ]);

    const [
      recentActivities,
      recentNotifications,
      unreadNotificationsCount,
      upcomingSessions,
      hPracticeSetting,
    ] = await Promise.all([
      prisma.auditLog.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { fullName: true, role: true } } },
      }),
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
      prisma.booking.findMany({
        where: {
          scheduledDate: { gte: todayStart },
          status: { in: ["CONFIRMED", "WAITING", "PENDING"] },
        },
        take: 6,
        orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          instructor: { include: { user: { select: { fullName: true } } } },
          vehicle: { select: { registrationNumber: true } },
        },
      }),
      prisma.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
    ]);

    const totalRevenue = payments.reduce(
      (sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid),
      0
    );
    const pendingPaymentsCount = payments.filter(
      (p) => p.status === "PENDING" || p.status === "PARTIAL"
    ).length;

    let outstandingPaymentsAmount = 0;
    let outstandingStudentsCount = 0;
    for (const stu of studentsWithLedger) {
      const fee = stu.course?.feeAmount ?? stu.payments[0]?.totalCourseFee ?? 0;
      if (fee <= 0) continue;
      const netPaid = stu.payments.reduce(
        (sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid),
        0
      );
      const totalDiscount = stu.discounts.reduce((sum, d) => sum + d.discountAmount, 0);
      const balance = Math.max(0, fee - netPaid - totalDiscount);
      if (balance > 0) {
        outstandingPaymentsAmount += balance;
        outstandingStudentsCount += 1;
      }
    }

    const instructorAvailability = instructorsList.map((inst) => ({
      id: inst.id,
      instructorCode: inst.instructorCode,
      fullName: inst.user.fullName,
      isAvailable: inst.isAvailable,
      vehicleCategories: inst.vehicleCategories,
      todaySessionsCount: inst.bookings.length,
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
