import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { invalidateAllUserSessions, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";
import { parseIstDate } from "@/lib/timezone";

const updateStudentSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  address: z.string().max(300).nullable().optional(),
  emergencyContact: z.string().max(120).nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
  learnerLicenceNumber: z.string().max(60).nullable().optional(),
  learnerLicenceExpiry: z.string().nullable().optional(),
  drivingLicenceNumber: z.string().max(60).nullable().optional(),
  drivingLicenceExpiry: z.string().nullable().optional(),
  twoWheelerTestDate: z.string().nullable().optional(),
  fourWheelerTestDate: z.string().nullable().optional(),
  drivingTestLocation: z.string().max(200).nullable().optional(),
  avatarUrl: z
    .string()
    .max(600_000)
    .nullable()
    .optional()
    .refine(
      (val) => !val || val.startsWith("https://") || val.startsWith("http://") || val.startsWith("data:image/"),
      "Avatar must be an image URL or image data URI"
    ),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "ACTIVE", "COMPLETED", "INACTIVE"]).optional(),
  action: z.enum(["APPROVE", "REJECT"]).optional(),
  courseId: z.string().nullable().optional(),
  assignedInstructorId: z.string().nullable().optional(),
  assignVehicleId: z.string().nullable().optional(),
  bookingId: z.string().optional(),
  isActive: z.boolean().optional(),
  rejectedReason: z.string().max(300).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

function parseOptionalDate(val: string | null | undefined): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === "") return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["ADMIN"]);
    const { id } = await context.params;

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            userCode: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            isActive: true,
            mustChangePassword: true,
            lastLoginAt: true,
            updatedAt: true,
          },
        },
        course: true,
        assignedInstructor: {
          include: {
            user: { select: { id: true, fullName: true } },
            vehicles: {
              select: { id: true, registrationNumber: true, makeModel: true, status: true },
            },
          },
        },
        bookings: {
          orderBy: [{ scheduledDate: "desc" }, { startTime: "desc" }],
          include: {
            instructor: { include: { user: { select: { fullName: true } } } },
            vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
          },
        },
        attendanceRecords: { orderBy: { date: "desc" } },
        progressRecords: { include: { category: true } },
        payments: {
          orderBy: { paymentDate: "desc" },
          include: { recordedBy: { select: { fullName: true } } },
        },
        discounts: {
          orderBy: { createdAt: "desc" },
          include: {
            voucher: { select: { code: true, title: true } },
            appliedBy: { select: { fullName: true } },
          },
        },
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    // Admin-only enrichment: approver name, notifications, audit logs, payment summary, attendance count
    const [approvedByUser, notifications, auditLogs, attendanceCounts] = await Promise.all([
      student.approvedById
        ? prisma.user.findUnique({
            where: { id: student.approvedById },
            select: { fullName: true, email: true },
          })
        : null,
      prisma.notification.findMany({
        where: { userId: student.userId },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.auditLog.findMany({
        where: { entityType: "StudentProfile", entityId: id },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { actor: { select: { fullName: true, role: true } } },
      }),
      getAggregatedAttendanceCounts([id]),
    ]);

    const stuWithFinancials = student as typeof student & {
      payments?: Array<{ amountPaid: number; isRefund: boolean; totalCourseFee: number; status: string }>;
      discounts?: Array<{ discountAmount: number }>;
    };
    const payments = stuWithFinancials.payments ?? [];
    const discounts = stuWithFinancials.discounts ?? [];
    const courseFee = student.course?.feeAmount ?? payments[0]?.totalCourseFee ?? 0;
    const amountPaid = payments.reduce((sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid), 0);
    const discountAmount = discounts.reduce((sum, d) => sum + d.discountAmount, 0);
    const outstandingBalance = Math.max(0, courseFee - amountPaid - discountAmount);
    let paymentStatus: "PAID" | "PARTIAL" | "PENDING" | "N/A" = "N/A";
    if (courseFee > 0) {
      if (outstandingBalance === 0) paymentStatus = "PAID";
      else if (amountPaid > 0 || discountAmount > 0) paymentStatus = "PARTIAL";
      else paymentStatus = "PENDING";
    }

    const profileCard = buildStudentProfileCardData({
      id: student.id,
      fullName: student.user.fullName,
      avatarUrl: student.user.avatarUrl,
      address: student.address,
      course: student.course,
      additionalClasses: student.additionalClasses,
      completedAttendanceCount: attendanceCounts.get(id)?.completed ?? 0,
      twoWheelerTestDate: student.twoWheelerTestDate,
      fourWheelerTestDate: student.fourWheelerTestDate,
    });

    return NextResponse.json({
      student: {
        ...student,
        profileCard,
        approvedByUser,
        paymentSummary: {
          courseFee,
          amountPaid,
          discountAmount,
          outstandingBalance,
          paymentStatus,
        },
        notifications,
        auditLogs,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateStudentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.studentProfile.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const data = parsed.data;
    const targetStatus =
      data.action === "APPROVE"
        ? "APPROVED"
        : data.action === "REJECT"
          ? "REJECTED"
          : data.status;

    // Prevent duplicate approvals and invalid state transitions
    if (data.action === "APPROVE" && (existing.status === "APPROVED" || existing.status === "ACTIVE")) {
      return NextResponse.json(
        { error: "Student registration is already approved." },
        { status: 409 }
      );
    }
    if (targetStatus) {
      if (existing.status === "COMPLETED" && (targetStatus === "PENDING" || targetStatus === "REJECTED")) {
        return NextResponse.json(
          { error: "Completed students cannot be reverted to PENDING or REJECTED." },
          { status: 400 }
        );
      }
      if (targetStatus === "REJECTED" && (!data.rejectedReason || data.rejectedReason.trim().length < 3)) {
        return NextResponse.json(
          { error: "A rejection reason (at least 3 characters) is required when rejecting a student." },
          { status: 400 }
        );
      }
    }

    // Validate instructor assignment if changing
    let newInstructorUserId: string | null = null;
    if (data.assignedInstructorId !== undefined && data.assignedInstructorId !== existing.assignedInstructorId) {
      if (data.assignedInstructorId) {
        const inst = await prisma.instructorProfile.findUnique({
          where: { id: data.assignedInstructorId },
          select: { id: true, isActive: true, isAvailable: true, userId: true },
        });
        if (!inst || !inst.isActive) {
          return NextResponse.json({ error: "Selected instructor is not active." }, { status: 400 });
        }
        if (!inst.isAvailable) {
          return NextResponse.json(
            { error: "Selected instructor is currently marked unavailable." },
            { status: 409 }
          );
        }
        newInstructorUserId = inst.userId;
      }
    }

    // Validate and handle vehicle assignment to upcoming booking(s)
    if (data.assignVehicleId !== undefined) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const targetBookings = await prisma.booking.findMany({
        where: {
          studentId: id,
          ...(data.bookingId ? { id: data.bookingId } : {}),
          status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
          ...(data.bookingId ? {} : { scheduledDate: { gte: todayStart } }),
        },
      });

      if (targetBookings.length === 0) {
        return NextResponse.json(
          { error: "No upcoming active bookings found for this student to assign a vehicle." },
          { status: 400 }
        );
      }

      if (data.assignVehicleId) {
        const vehicle = await prisma.vehicle.findUnique({ where: { id: data.assignVehicleId } });
        if (!vehicle || !vehicle.isActive) {
          return NextResponse.json({ error: "Selected vehicle is not active." }, { status: 400 });
        }
        if (vehicle.status === "MAINTENANCE" || vehicle.status === "INACTIVE") {
          return NextResponse.json(
            { error: `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status.toLowerCase()}.` },
            { status: 409 }
          );
        }

        // Check time-slot conflicts against other students' active bookings
        for (const tb of targetBookings) {
          const dayStart = new Date(tb.scheduledDate);
          dayStart.setHours(0, 0, 0, 0);
          const dayEnd = new Date(dayStart);
          dayEnd.setDate(dayEnd.getDate() + 1);

          const otherBookings = await prisma.booking.findMany({
            where: {
              id: { not: tb.id },
              studentId: { not: id },
              vehicleId: data.assignVehicleId,
              scheduledDate: { gte: dayStart, lt: dayEnd },
              status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
            },
            select: { bookingCode: true, startTime: true, endTime: true },
          });

          const conflict = otherBookings.find((ob) =>
            timesOverlap(tb.startTime, tb.endTime, ob.startTime, ob.endTime)
          );
          if (conflict) {
            return NextResponse.json(
              {
                error: `Vehicle ${vehicle.registrationNumber} conflicts with booking ${conflict.bookingCode} (${conflict.startTime}–${conflict.endTime}).`,
              },
              { status: 409 }
            );
          }
        }

        await prisma.$transaction(async (tx) => {
          await tx.booking.updateMany({
            where: { id: { in: targetBookings.map((b) => b.id) } },
            data: { vehicleId: data.assignVehicleId },
          });
          if (vehicle.status === "AVAILABLE") {
            await tx.vehicle.update({
              where: { id: vehicle.id },
              data: { status: "ASSIGNED" },
            });
          }
        });

        await recordAuditLog({
          actorId: session.userId,
          actorRole: session.role,
          action: "ADMIN_ASSIGNED_VEHICLE_TO_STUDENT",
          entityType: "StudentProfile",
          entityId: id,
          details: {
            vehicleId: data.assignVehicleId,
            registrationNumber: vehicle.registrationNumber,
            bookingCount: targetBookings.length,
          },
        });

        await dispatchNotification({
          userId: existing.userId,
          title: "Training Vehicle Assigned",
          message: `Vehicle ${vehicle.registrationNumber} (${vehicle.makeModel}) has been assigned to your upcoming session(s).`,
          type: "ASSIGNMENT",
          linkUrl: "/student/bookings",
        });
      } else {
        await prisma.booking.updateMany({
          where: { id: { in: targetBookings.map((b) => b.id) } },
          data: { vehicleId: null },
        });
        await recordAuditLog({
          actorId: session.userId,
          actorRole: session.role,
          action: "ADMIN_UNASSIGNED_VEHICLE_FROM_STUDENT",
          entityType: "StudentProfile",
          entityId: id,
          details: { bookingCount: targetBookings.length },
        });
      }
    }

    const dob = parseOptionalDate(data.dateOfBirth);
    const llExpiry = parseOptionalDate(data.learnerLicenceExpiry);
    const dlExpiry = parseOptionalDate(data.drivingLicenceExpiry);
    const twoWheelerTestDate =
      data.twoWheelerTestDate === undefined
        ? undefined
        : data.twoWheelerTestDate === null || data.twoWheelerTestDate === ""
          ? null
          : parseIstDate(data.twoWheelerTestDate);
    const fourWheelerTestDate =
      data.fourWheelerTestDate === undefined
        ? undefined
        : data.fourWheelerTestDate === null || data.fourWheelerTestDate === ""
          ? null
          : parseIstDate(data.fourWheelerTestDate);

    const userIsActiveUpdate =
      data.isActive !== undefined
        ? data.isActive
        : targetStatus === "INACTIVE" || targetStatus === "REJECTED"
          ? false
          : targetStatus === "APPROVED" || targetStatus === "ACTIVE"
            ? true
            : undefined;

    const updated = await prisma.studentProfile.update({
      where: { id },
      data: {
        ...(targetStatus ? { status: targetStatus } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.emergencyContact !== undefined ? { emergencyContact: data.emergencyContact } : {}),
        ...(dob !== undefined ? { dateOfBirth: dob } : {}),
        ...(data.learnerLicenceNumber !== undefined
          ? { learnerLicenceNumber: data.learnerLicenceNumber }
          : {}),
        ...(llExpiry !== undefined ? { learnerLicenceExpiry: llExpiry } : {}),
        ...(data.drivingLicenceNumber !== undefined
          ? { drivingLicenceNumber: data.drivingLicenceNumber }
          : {}),
        ...(dlExpiry !== undefined ? { drivingLicenceExpiry: dlExpiry } : {}),
        ...(twoWheelerTestDate !== undefined ? { twoWheelerTestDate } : {}),
        ...(fourWheelerTestDate !== undefined ? { fourWheelerTestDate } : {}),
        ...(data.drivingTestLocation !== undefined
          ? { drivingTestLocation: data.drivingTestLocation?.trim() || null }
          : {}),
        ...(data.courseId !== undefined
          ? data.courseId
            ? { course: { connect: { id: data.courseId } } }
            : { course: { disconnect: true } }
          : {}),
        ...(data.assignedInstructorId !== undefined
          ? data.assignedInstructorId
            ? { assignedInstructor: { connect: { id: data.assignedInstructorId } } }
            : { assignedInstructor: { disconnect: true } }
          : {}),
        ...(data.rejectedReason !== undefined ? { rejectedReason: data.rejectedReason } : {}),
        ...(targetStatus === "APPROVED" || targetStatus === "ACTIVE"
          ? { rejectedReason: null }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...((targetStatus === "APPROVED" || targetStatus === "ACTIVE") && !existing.approvedAt
          ? { approvedAt: new Date(), approvedById: session.userId }
          : {}),
        user: {
          update: {
            ...(data.fullName ? { fullName: data.fullName.trim() } : {}),
            ...(data.phone ? { phone: data.phone.trim() } : {}),
            ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
            ...(userIsActiveUpdate !== undefined ? { isActive: userIsActiveUpdate } : {}),
          },
        },
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, isActive: true } },
        course: true,
        assignedInstructor: { include: { user: { select: { fullName: true } } } },
      },
    });

    const shouldInvalidateSessions =
      userIsActiveUpdate === false ||
      targetStatus === "PENDING" ||
      targetStatus === "REJECTED" ||
      targetStatus === "INACTIVE";

    if (shouldInvalidateSessions) {
      await invalidateAllUserSessions(existing.userId);
    }

    const auditAction =
      targetStatus === "APPROVED" || (targetStatus === "ACTIVE" && existing.status === "PENDING")
        ? "ADMIN_APPROVED_STUDENT"
        : targetStatus === "REJECTED"
          ? "ADMIN_REJECTED_STUDENT"
          : data.assignedInstructorId !== undefined &&
              data.assignedInstructorId !== existing.assignedInstructorId
            ? "ADMIN_ASSIGNED_INSTRUCTOR"
            : data.isActive !== undefined
              ? "ADMIN_UPDATED_ACCOUNT_ACCESS"
              : "ADMIN_UPDATED_STUDENT";

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: auditAction,
      entityType: "StudentProfile",
      entityId: id,
      details: data,
    });

    if (targetStatus && targetStatus !== existing.status) {
      await dispatchNotification({
        userId: existing.userId,
        title: `Account Status: ${targetStatus}`,
        message:
          targetStatus === "APPROVED" || targetStatus === "ACTIVE"
            ? "Your Veena Driving School student account has been approved. You can now book training sessions."
            : targetStatus === "REJECTED"
              ? `Your registration was not approved. Reason: ${data.rejectedReason}`
              : `Your account status was updated to ${targetStatus}.`,
        type: "APPROVAL",
        linkUrl: "/student",
      });
    }

    if (newInstructorUserId) {
      await Promise.all([
        dispatchNotification({
          userId: existing.userId,
          title: "Instructor Assigned",
          message: `Instructor ${updated.assignedInstructor?.user.fullName ?? ""} has been assigned to your training.`,
          type: "ASSIGNMENT",
          linkUrl: "/student/instructor",
        }),
        dispatchNotification({
          userId: newInstructorUserId,
          title: "New Student Assigned",
          message: `${updated.user.fullName} (${updated.studentCode}) has been assigned to you.`,
          type: "ASSIGNMENT",
          linkUrl: `/instructor/students/${id}`,
        }),
      ]);
    }

    if (data.isActive !== undefined && data.isActive !== existing.user.isActive && !targetStatus) {
      await dispatchNotification({
        userId: existing.userId,
        title: data.isActive ? "Account Access Activated" : "Account Access Deactivated",
        message: data.isActive
          ? "Your Veena Driving School portal access has been activated."
          : "Your Veena Driving School portal access has been temporarily deactivated. Contact the office for assistance.",
        type: "SYSTEM",
        linkUrl: "/student",
      });
    }

    return NextResponse.json({ student: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
