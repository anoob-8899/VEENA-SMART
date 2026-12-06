import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    const session = await requireRole(["STUDENT"]);
    const student = await prisma.studentProfile.findUnique({
      where: { userId: session.userId },
      include: {
        user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
        course: true,
        assignedInstructor: {
          include: {
            user: { select: { fullName: true, phone: true, avatarUrl: true } },
            vehicles: true,
            reviews: {
              where: { isModerated: false },
              include: { student: { include: { user: { select: { fullName: true } } } } },
              orderBy: { createdAt: "desc" },
            },
          },
        },
        bookings: {
          orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
          include: {
            instructor: { include: { user: { select: { fullName: true } } } },
            vehicle: { select: { registrationNumber: true, makeModel: true, status: true } },
            practiceType: { select: { name: true, defaultDurationMinutes: true } },
            queueEntry: true,
          },
        },
        progressRecords: { include: { category: true } },
        attendanceRecords: { orderBy: { date: "desc" } },
        payments: { orderBy: { paymentDate: "desc" } },
        discounts: {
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
        },
        reviews: true,
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
    }

    const [notifications, categories, settings, activeVouchers] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.trainingCategoryConfig.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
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
      prisma.voucher.findMany({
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
    ]);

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
