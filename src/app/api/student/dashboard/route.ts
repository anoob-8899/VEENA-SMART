import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, withDbRetry } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";

export async function GET(req: Request) {
  try {
    const session = await requireRole(["STUDENT"]);
    if (!session.studentProfile?.id) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const url = new URL(req.url);
    const isSummary = url.searchParams.get("scope") === "summary";
    const studentId = session.studentProfile.id;
    const assignedInstructorId = session.studentProfile.assignedInstructorId;

    const [
      studentCore,
      assignedInstructor,
      bookingRows,
      progressRecords,
      payments,
      discounts,
      notifications,
      settings,
      attendanceRecords,
      studentReviews,
      categories,
      activeVouchers,
      attendanceCounts,
    ] = await withDbRetry(
      () =>
        Promise.all([
      prisma.studentProfile.findUnique({
        where: { id: studentId },
        include: {
          user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
          course: true,
        },
      }),
      assignedInstructorId
        ? prisma.instructorProfile.findUnique({
            where: { id: assignedInstructorId },
            include: {
              user: { select: { fullName: true, phone: true, avatarUrl: true } },
              vehicles: true,
              ...(isSummary
                ? {}
                : {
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
                  }),
            },
          })
        : Promise.resolve(null),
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
          dailyStatusUpdatedAt: Date | null;
          dailyStatusNote: string | null;
          queuePosition: number | null;
          notes: string | null;
          instructorId: string;
          instructorCode: string;
          instructorFullName: string;
          vehicleRegistrationNumber: string | null;
          vehicleMakeModel: string | null;
          vehicleStatus: string | null;
          practiceTypeName: string | null;
          defaultDurationMinutes: number | null;
          queueEntryId: string | null;
          queueEntryStatus: string | null;
          queueEntryPosition: number | null;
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
          b."dailyStatusUpdatedAt",
          b."dailyStatusNote",
          b."queuePosition",
          b.notes,
          ip.id AS "instructorId",
          ip."instructorCode",
          iu."fullName" AS "instructorFullName",
          v."registrationNumber" AS "vehicleRegistrationNumber",
          v."makeModel" AS "vehicleMakeModel",
          v.status::text AS "vehicleStatus",
          pt.name AS "practiceTypeName",
          pt."defaultDurationMinutes",
          bq.id AS "queueEntryId",
          bq.status::text AS "queueEntryStatus",
          bq.position AS "queueEntryPosition"
        FROM "Booking" b
        INNER JOIN "InstructorProfile" ip ON ip.id = b."instructorId"
        INNER JOIN "User" iu ON iu.id = ip."userId"
        LEFT JOIN "Vehicle" v ON v.id = b."vehicleId"
        LEFT JOIN "PracticeType" pt ON pt.id = b."practiceTypeId"
        LEFT JOIN "BookingQueue" bq ON bq."bookingId" = b.id
        WHERE b."studentId" = ${studentId}
        ORDER BY b."scheduledDate" ASC, b."startTime" ASC
        LIMIT 100
      `,
      prisma.studentProgress.findMany({
        where: { studentId },
        include: { category: true },
      }),
      prisma.paymentRecord.findMany({
        where: { studentId },
        orderBy: { paymentDate: "desc" },
        take: 100,
      }),
      prisma.discountRecord.findMany({
        where: { studentId },
        orderBy: { createdAt: "desc" },
        include: {
          voucher: {
            select: {
              code: true,
              title: true,
              discountType: true,
              discountValue: true,
            },
          },
        },
      }),
      prisma.notification.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.schoolSetting.findMany({
        where: {
          key: {
            in: [
              "default_registration_fee",
              "voucher_min_threshold",
              "voucher_discount_amount",
              "h_practice_capacity",
              "road_practice_capacity",
            ],
          },
        },
      }),
      isSummary
        ? Promise.resolve([])
        : prisma.attendanceRecord.findMany({
            where: { studentId },
            orderBy: { date: "desc" },
            take: 100,
          }),
      isSummary
        ? Promise.resolve([])
        : prisma.instructorReview.findMany({
            where: { studentId },
          }),
      isSummary
        ? Promise.resolve([])
        : prisma.trainingCategoryConfig.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          }),
      isSummary
        ? Promise.resolve([])
        : prisma.voucher.findMany({
            where: { isActive: true },
            orderBy: { minCourseFee: "asc" },
            select: {
              id: true,
              code: true,
              title: true,
              description: true,
              discountType: true,
              discountValue: true,
              minCourseFee: true,
              validUntil: true,
            },
          }),
      getAggregatedAttendanceCounts([studentId]),
    ]),
      { maxRetries: 2, baseDelayMs: 150, label: "studentDashboard.get" }
    );

    if (!studentCore) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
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
      dailyStatusUpdatedAt: b.dailyStatusUpdatedAt,
      dailyStatusNote: b.dailyStatusNote,
      queuePosition: b.queuePosition,
      notes: b.notes,
      instructor: {
        id: b.instructorId,
        instructorCode: b.instructorCode,
        user: { fullName: b.instructorFullName },
      },
      vehicle: b.vehicleRegistrationNumber
        ? {
            registrationNumber: b.vehicleRegistrationNumber,
            makeModel: b.vehicleMakeModel ?? "",
            status: b.vehicleStatus ?? "AVAILABLE",
          }
        : null,
      practiceType: b.practiceTypeName
        ? {
            name: b.practiceTypeName,
            defaultDurationMinutes: b.defaultDurationMinutes ?? 45,
          }
        : null,
      queueEntry: b.queueEntryId
        ? {
            id: b.queueEntryId,
            status: b.queueEntryStatus ?? "WAITING",
            position: b.queueEntryPosition ?? 1,
          }
        : null,
    }));

    const profileCard = buildStudentProfileCardData({
      id: studentCore.id,
      fullName: studentCore.user.fullName,
      avatarUrl: studentCore.user.avatarUrl,
      address: studentCore.address,
      course: studentCore.course,
      additionalClasses: studentCore.additionalClasses,
      completedAttendanceCount: attendanceCounts.get(studentId)?.completed ?? 0,
      twoWheelerTestDate: studentCore.twoWheelerTestDate,
      fourWheelerTestDate: studentCore.fourWheelerTestDate,
    });

    const student = {
      ...studentCore,
      assignedInstructor,
      bookings,
      progressRecords,
      attendanceRecords,
      payments,
      discounts,
      reviews: studentReviews,
      profileCard,
    };

    const settingsMap = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    const paymentConfig = {
      defaultRegistrationFee: Number(settingsMap.default_registration_fee ?? "12500"),
      voucherMinThreshold: Number(settingsMap.voucher_min_threshold ?? "15000"),
      voucherDiscountAmount: Number(settingsMap.voucher_discount_amount ?? "1000"),
    };

    return NextResponse.json({
      student,
      notifications,
      categories,
      paymentConfig,
      activeVouchers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const optionalDateStr = z
  .string()
  .nullable()
  .optional()
  .refine((val) => !val || !Number.isNaN(Date.parse(val)), "Invalid date");

const updateProfileSchema = z.object({
  phone: z.string().min(8).max(20).optional(),
  address: z.string().max(250).nullable().optional(),
  emergencyContact: z.string().max(40).nullable().optional(),
  dateOfBirth: optionalDateStr,
  learnerLicenceNumber: z.string().max(40).nullable().optional(),
  learnerLicenceExpiry: optionalDateStr,
  drivingLicenceNumber: z.string().max(40).nullable().optional(),
  drivingLicenceExpiry: optionalDateStr,
  avatarUrl: z
    .string()
    .max(600_000)
    .nullable()
    .optional()
    .refine(
      (val) =>
        !val ||
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("data:image/"),
      "Avatar must be an image URL or image data URI"
    ),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["STUDENT"]);
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile update", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.studentProfile.update({
      where: { userId: session.userId },
      data: {
        ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
        ...(data.emergencyContact !== undefined
          ? { emergencyContact: data.emergencyContact?.trim() || null }
          : {}),
        ...(data.dateOfBirth !== undefined
          ? { dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null }
          : {}),
        ...(data.learnerLicenceNumber !== undefined
          ? { learnerLicenceNumber: data.learnerLicenceNumber?.trim().toUpperCase() || null }
          : {}),
        ...(data.learnerLicenceExpiry !== undefined
          ? { learnerLicenceExpiry: data.learnerLicenceExpiry ? new Date(data.learnerLicenceExpiry) : null }
          : {}),
        ...(data.drivingLicenceNumber !== undefined
          ? { drivingLicenceNumber: data.drivingLicenceNumber?.trim().toUpperCase() || null }
          : {}),
        ...(data.drivingLicenceExpiry !== undefined
          ? { drivingLicenceExpiry: data.drivingLicenceExpiry ? new Date(data.drivingLicenceExpiry) : null }
          : {}),
        user: {
          update: {
            ...(data.phone ? { phone: data.phone.trim() } : {}),
            ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl || null } : {}),
          },
        },
      },
      include: {
        user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "STUDENT_UPDATED_PROFILE",
      entityType: "StudentProfile",
      entityId: updated.id,
      details: {
        updatedFields: Object.keys(data).filter((k) => k !== "avatarUrl"),
        avatarUpdated: data.avatarUrl !== undefined,
      },
    });

    return NextResponse.json({ student: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
