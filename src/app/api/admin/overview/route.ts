import { NextResponse } from "next/server";
import { prisma, withDbRetry } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { getCachedValue, setCachedValue } from "@/lib/server-cache";

const OVERVIEW_CACHE_TTL_MS = 12_000;

interface ConsolidatedStatsRow {
  total_students: bigint | number;
  pending_approvals: bigint | number;
  approved_students: bigint | number;
  active_students: bigint | number;
  total_instructors: bigint | number;
  available_instructors: bigint | number;
  total_vehicles: bigint | number;
  available_vehicles: bigint | number;
  assigned_vehicles: bigint | number;
  today_scheduled_sessions: bigint | number;
  today_completed_sessions: bigint | number;
  total_completed_sessions: bigint | number;
  waiting_h_practice_students: bigint | number;
  total_revenue: bigint | number;
  pending_payments_count: bigint | number;
  outstanding_amount: bigint | number;
  outstanding_count: bigint | number;
  unread_notifications_count: bigint | number;
  h_practice_capacity: string | null;
}

interface AdminOverviewPayload {
  stats: {
    totalStudents: number;
    pendingApprovals: number;
    approvedStudents: number;
    activeStudents: number;
    totalInstructors: number;
    availableInstructors: number;
    totalVehicles: number;
    availableVehicles: number;
    assignedVehicles: number;
    todayScheduledSessions: number;
    todayCompletedSessions: number;
    totalCompletedSessions: number;
    waitingHPracticeStudents: number;
    pendingPaymentsCount: number;
    outstandingPaymentsAmount: number;
    outstandingStudentsCount: number;
    totalRevenue: number;
    unreadNotificationsCount: number;
    hPracticeCapacity: number;
  };
  instructorAvailability: Array<{
    id: string;
    instructorCode: string;
    fullName: string;
    isAvailable: boolean;
    vehicleCategories: string[];
    todaySessionsCount: number;
  }>;
  recentRegistrations: Array<{
    id: string;
    studentCode: string;
    status: string;
    registrationDate: Date;
    user: { fullName: string; email: string; phone: string };
    course: { name: string } | null;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: Date;
    actor: { fullName: string; role: string };
  }>;
  recentNotifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    linkUrl: string | null;
    createdAt: Date;
  }>;
  upcomingSessions: Array<{
    id: string;
    bookingCode: string;
    sessionType: string;
    startTime: string;
    endTime: string;
    status: string;
    dailyStatus: string;
    queuePosition: number | null;
    student: { user: { fullName: string } };
    instructor: { user: { fullName: string } };
    vehicle: { registrationNumber: string } | null;
  }>;
  degradedSections: string[];
  generatedAt: string;
}

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const url = new URL(req.url);
    const forceFresh = url.searchParams.get("fresh") === "1";
    const cacheKey = `admin:overview:${session.userId}`;

    if (!forceFresh) {
      const cached = getCachedValue<AdminOverviewPayload>(cacheKey);
      if (cached) {
        return NextResponse.json(cached.value, {
          headers: {
            "Cache-Control": "private, no-store",
            "X-Cache": "HIT",
          },
        });
      }
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    // 1. Consolidated KPI & ledger query (replaces 11 separate queries with 1 round-trip)
    const statsRows = await withDbRetry(
      () =>
        prisma.$queryRaw<ConsolidatedStatsRow[]>`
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
            (SELECT COUNT(*) FROM "StudentProfile") AS total_students,
            (SELECT COUNT(*) FROM "StudentProfile" WHERE status = 'PENDING') AS pending_approvals,
            (SELECT COUNT(*) FROM "StudentProfile" WHERE status = 'APPROVED') AS approved_students,
            (SELECT COUNT(*) FROM "StudentProfile" WHERE status = 'ACTIVE') AS active_students,
            (SELECT COUNT(*) FROM "InstructorProfile" WHERE "isActive" = true) AS total_instructors,
            (SELECT COUNT(*) FROM "InstructorProfile" WHERE "isActive" = true AND "isAvailable" = true) AS available_instructors,
            (SELECT COUNT(*) FROM "Vehicle" WHERE "isActive" = true) AS total_vehicles,
            (SELECT COUNT(*) FROM "Vehicle" WHERE "isActive" = true AND status = 'AVAILABLE') AS available_vehicles,
            (SELECT COUNT(*) FROM "Vehicle" WHERE "isActive" = true AND (status IN ('ASSIGNED', 'IN_TRAINING') OR "assignedInstructorId" IS NOT NULL)) AS assigned_vehicles,
            (SELECT COUNT(*) FROM "Booking" WHERE "scheduledDate" >= ${todayStart} AND "scheduledDate" < ${todayEnd} AND status IN ('PENDING', 'CONFIRMED', 'WAITING')) AS today_scheduled_sessions,
            (SELECT COUNT(*) FROM "Booking" WHERE "scheduledDate" >= ${todayStart} AND "scheduledDate" < ${todayEnd} AND status = 'COMPLETED') AS today_completed_sessions,
            (SELECT COUNT(*) FROM "Booking" WHERE status = 'COMPLETED') AS total_completed_sessions,
            (SELECT COUNT(*) FROM "Booking" WHERE "sessionType" = 'H_PRACTICE' AND status = 'WAITING') AS waiting_h_practice_students,
            (SELECT COALESCE(SUM(CASE WHEN "isRefund" THEN -"amountPaid" ELSE "amountPaid" END), 0) FROM "PaymentRecord") AS total_revenue,
            (SELECT COUNT(*) FROM "PaymentRecord" WHERE status IN ('PENDING', 'PARTIAL')) AS pending_payments_count,
            (SELECT COALESCE(SUM(GREATEST(0, fee - net_paid - total_discount)), 0) FROM student_ledger WHERE fee > 0) AS outstanding_amount,
            (SELECT COUNT(*) FROM student_ledger WHERE fee > 0 AND (fee - net_paid - total_discount) > 0) AS outstanding_count,
            (SELECT COUNT(*) FROM "Notification" WHERE "userId" = ${session.userId} AND "isRead" = false) AS unread_notifications_count,
            (SELECT value FROM "SchoolSetting" WHERE key = 'h_practice_capacity' LIMIT 1) AS h_practice_capacity
        `,
      { maxRetries: 2, baseDelayMs: 150, label: "adminOverview.stats" }
    );

    const row = statsRows[0];

    // 2. Non-critical dashboard sections fetched with graceful isolation:
    // a failure in one panel does not block the entire command center.
    const [
      instructorsResult,
      registrationsResult,
      activitiesResult,
      notificationsResult,
      upcomingResult,
    ] = await Promise.allSettled([
      withDbRetry(
        () =>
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
        { maxRetries: 1, baseDelayMs: 120, label: "adminOverview.instructors" }
      ),
      withDbRetry(
        () =>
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
        { maxRetries: 1, baseDelayMs: 120, label: "adminOverview.registrations" }
      ),
      withDbRetry(
        () =>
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
        { maxRetries: 1, baseDelayMs: 120, label: "adminOverview.activities" }
      ),
      withDbRetry(
        () =>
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
        { maxRetries: 1, baseDelayMs: 120, label: "adminOverview.notifications" }
      ),
      withDbRetry(
        () =>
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
        { maxRetries: 1, baseDelayMs: 120, label: "adminOverview.upcomingSessions" }
      ),
    ]);

    const degradedSections: string[] = [];

    const instructorAvailability =
      instructorsResult.status === "fulfilled"
        ? instructorsResult.value.map((inst) => ({
            id: inst.id,
            instructorCode: inst.instructorCode,
            fullName: inst.fullName,
            isAvailable: inst.isAvailable,
            vehicleCategories: inst.vehicleCategories,
            todaySessionsCount: Number(inst.todaySessionsCount ?? 0),
          }))
        : (degradedSections.push("instructorAvailability"), []);

    const recentRegistrations =
      registrationsResult.status === "fulfilled"
        ? registrationsResult.value.map((r) => ({
            id: r.id,
            studentCode: r.studentCode,
            status: r.status,
            registrationDate: r.registrationDate,
            user: { fullName: r.fullName, email: r.email, phone: r.phone },
            course: r.courseName ? { name: r.courseName } : null,
          }))
        : (degradedSections.push("recentRegistrations"), []);

    const recentActivities =
      activitiesResult.status === "fulfilled"
        ? activitiesResult.value.map((a) => ({
            id: a.id,
            action: a.action,
            entityType: a.entityType,
            createdAt: a.createdAt,
            actor: { fullName: a.actorFullName, role: a.actorRole },
          }))
        : (degradedSections.push("recentActivities"), []);

    const recentNotifications =
      notificationsResult.status === "fulfilled"
        ? notificationsResult.value
        : (degradedSections.push("recentNotifications"), []);

    const upcomingSessions =
      upcomingResult.status === "fulfilled"
        ? upcomingResult.value.map((s) => ({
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
          }))
        : (degradedSections.push("upcomingSessions"), []);

    const payload: AdminOverviewPayload = {
      stats: {
        totalStudents: Number(row?.total_students ?? 0),
        pendingApprovals: Number(row?.pending_approvals ?? 0),
        approvedStudents: Number(row?.approved_students ?? 0),
        activeStudents: Number(row?.active_students ?? 0),
        totalInstructors: Number(row?.total_instructors ?? 0),
        availableInstructors: Number(row?.available_instructors ?? 0),
        totalVehicles: Number(row?.total_vehicles ?? 0),
        availableVehicles: Number(row?.available_vehicles ?? 0),
        assignedVehicles: Number(row?.assigned_vehicles ?? 0),
        todayScheduledSessions: Number(row?.today_scheduled_sessions ?? 0),
        todayCompletedSessions: Number(row?.today_completed_sessions ?? 0),
        totalCompletedSessions: Number(row?.total_completed_sessions ?? 0),
        waitingHPracticeStudents: Number(row?.waiting_h_practice_students ?? 0),
        pendingPaymentsCount: Number(row?.pending_payments_count ?? 0),
        outstandingPaymentsAmount: Number(row?.outstanding_amount ?? 0),
        outstandingStudentsCount: Number(row?.outstanding_count ?? 0),
        totalRevenue: Number(row?.total_revenue ?? 0),
        unreadNotificationsCount: Number(row?.unread_notifications_count ?? 0),
        hPracticeCapacity: Number(row?.h_practice_capacity ?? "1"),
      },
      instructorAvailability,
      recentRegistrations,
      recentActivities,
      recentNotifications,
      upcomingSessions,
      degradedSections,
      generatedAt: new Date().toISOString(),
    };

    // Only cache complete (non-degraded) responses
    if (degradedSections.length === 0) {
      setCachedValue(cacheKey, payload, OVERVIEW_CACHE_TTL_MS);
    }

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Cache": "MISS",
      },
    });
  } catch (err) {
    return handleApiError(err, { route: "/api/admin/overview" });
  }
}
