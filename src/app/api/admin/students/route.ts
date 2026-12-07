import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  generateTemporaryPassword,
  hashPassword,
  requireRole,
  validatePasswordStrength,
} from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";

const createStudentSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  studentCode: z
    .string()
    .trim()
    .min(4)
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/, "Student ID may only contain letters, numbers, and hyphens")
    .optional()
    .or(z.literal("")),
  password: z.string().max(100).optional(),
  generateTempPassword: z.boolean().optional(),
  address: z.string().max(300).optional(),
  emergencyContact: z.string().max(120).optional(),
  learnerLicenceNumber: z.string().max(60).optional(),
  drivingLicenceNumber: z.string().max(60).optional(),
  courseId: z.string().optional(),
  assignedInstructorId: z.string().optional(),
  status: z.enum(["PENDING", "APPROVED", "ACTIVE"]).default("ACTIVE"),
});

function computePaymentSummary(
  courseFeeAmount: number | null | undefined,
  payments: Array<{ amountPaid: number; isRefund: boolean; totalCourseFee: number; status: string }>,
  discounts: Array<{ discountAmount: number }>
) {
  const courseFee = courseFeeAmount ?? payments[0]?.totalCourseFee ?? 0;
  const netPaid = payments.reduce((sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid), 0);
  const discountAmount = discounts.reduce((sum, d) => sum + d.discountAmount, 0);
  const outstandingBalance = Math.max(0, courseFee - netPaid - discountAmount);

  let paymentStatus: "PAID" | "PARTIAL" | "PENDING" | "N/A" = "N/A";
  if (courseFee > 0) {
    if (outstandingBalance === 0) paymentStatus = "PAID";
    else if (netPaid > 0 || discountAmount > 0) paymentStatus = "PARTIAL";
    else paymentStatus = "PENDING";
  }

  return {
    courseFee,
    amountPaid: netPaid,
    discountAmount,
    outstandingBalance,
    paymentStatus,
  };
}

export async function GET(req: Request) {
  try {
    await requireRole(["ADMIN"]);
    const url = new URL(req.url);
    const search = url.searchParams.get("search")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "";
    const instructorId = url.searchParams.get("instructorId") ?? "";
    const courseId = url.searchParams.get("courseId") ?? "";
    const dateFrom = url.searchParams.get("dateFrom") ?? "";
    const dateTo = url.searchParams.get("dateTo") ?? "";
    const sortBy = url.searchParams.get("sortBy") === "studentName" ? "studentName" : "registrationDate";
    const sortDir = url.searchParams.get("sortDir") === "asc" ? "asc" : "desc";
    const pageParam = url.searchParams.get("page");
    const pageSizeParam = url.searchParams.get("pageSize");
    const minimal = url.searchParams.get("minimal") === "1";

    const scopedInstructorId = instructorId;

    const registrationDateFilter: Prisma.DateTimeFilter = {};
    if (dateFrom) {
      const parsedFrom = new Date(dateFrom);
      if (!Number.isNaN(parsedFrom.getTime())) {
        parsedFrom.setHours(0, 0, 0, 0);
        registrationDateFilter.gte = parsedFrom;
      }
    }
    if (dateTo) {
      const parsedTo = new Date(dateTo);
      if (!Number.isNaN(parsedTo.getTime())) {
        parsedTo.setHours(23, 59, 59, 999);
        registrationDateFilter.lte = parsedTo;
      }
    }

    const where: Prisma.StudentProfileWhereInput = {
      ...(status ? { status: status as never } : {}),
      ...(scopedInstructorId ? { assignedInstructorId: scopedInstructorId } : {}),
      ...(courseId ? { courseId } : {}),
      ...(Object.keys(registrationDateFilter).length > 0
        ? { registrationDate: registrationDateFilter }
        : {}),
      ...(search
        ? {
            OR: [
              { studentCode: { contains: search, mode: "insensitive" } },
              { learnerLicenceNumber: { contains: search, mode: "insensitive" } },
              { drivingLicenceNumber: { contains: search, mode: "insensitive" } },
              { user: { fullName: { contains: search, mode: "insensitive" } } },
              { user: { email: { contains: search, mode: "insensitive" } } },
              { user: { phone: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.StudentProfileOrderByWithRelationInput =
      sortBy === "studentName"
        ? { user: { fullName: sortDir } }
        : { registrationDate: sortDir };

    if (minimal) {
      const students = await prisma.studentProfile.findMany({
        where,
        select: {
          id: true,
          studentCode: true,
          status: true,
          assignedInstructorId: true,
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          course: { select: { id: true, name: true, feeAmount: true } },
        },
        orderBy,
      });
      return NextResponse.json({ students });
    }

    const isPaginated = pageParam !== null;
    const page = Math.max(1, Number(pageParam ?? "1") || 1);
    const pageSize = Math.min(100, Math.max(1, Number(pageSizeParam ?? "10") || 10));

    const [total, rawStudents] = await Promise.all([
      prisma.studentProfile.count({ where }),
      prisma.studentProfile.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              avatarUrl: true,
              isActive: true,
            },
          },
          course: true,
          assignedInstructor: { include: { user: { select: { fullName: true } } } },
          bookings: {
            select: {
              sessionType: true,
              scheduledDate: true,
              status: true,
              dailyStatus: true,
            },
          },
          payments: {
            select: { amountPaid: true, isRefund: true, totalCourseFee: true, status: true },
            orderBy: { paymentDate: "desc" as const },
          },
          discounts: {
            select: { discountAmount: true },
          },
        },
        orderBy,
        ...(isPaginated ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      }),
    ]);

    const attendanceCounts = await getAggregatedAttendanceCounts(
      rawStudents.map((s) => s.id)
    );

    const students = rawStudents.map((stu) => {
      const paymentSummary = computePaymentSummary(
        stu.course?.feeAmount,
        stu.payments ?? [],
        stu.discounts ?? []
      );
      const profileCard = buildStudentProfileCardData({
        id: stu.id,
        fullName: stu.user.fullName,
        avatarUrl: stu.user.avatarUrl,
        address: stu.address,
        course: stu.course,
        additionalClasses: stu.additionalClasses,
        completedAttendanceCount: attendanceCounts.get(stu.id)?.completed ?? 0,
        twoWheelerTestDate: stu.twoWheelerTestDate,
        fourWheelerTestDate: stu.fourWheelerTestDate,
      });
      return {
        ...stu,
        bookings: undefined,
        payments: undefined,
        discounts: undefined,
        paymentSummary,
        profileCard,
      };
    });

    return NextResponse.json({
      students,
      pagination: {
        page,
        pageSize: isPaginated ? pageSize : total || 1,
        total,
        totalPages: isPaginated ? Math.max(1, Math.ceil(total / pageSize)) : 1,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid student payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
    }

    let temporaryPassword = parsed.data.password?.trim() ?? "";
    if (parsed.data.generateTempPassword) {
      temporaryPassword = generateTemporaryPassword(12);
    } else if (!temporaryPassword) {
      return NextResponse.json(
        { error: "A temporary password is required (or select auto-generate)." },
        { status: 400 }
      );
    } else {
      const strengthError = validatePasswordStrength(temporaryPassword);
      if (strengthError) {
        return NextResponse.json({ error: strengthError }, { status: 400 });
      }
    }

    const requestedCode = parsed.data.studentCode?.trim().toUpperCase();
    const studentCode = requestedCode || generateShortCode("VDS-STU");
    const [existingStuCode, existingUserCode] = await Promise.all([
      prisma.studentProfile.findUnique({ where: { studentCode }, select: { id: true } }),
      prisma.user.findUnique({ where: { userCode: studentCode }, select: { id: true } }),
    ]);
    if (existingStuCode || existingUserCode) {
      return NextResponse.json(
        { error: `Student ID "${studentCode}" is already assigned.` },
        { status: 409 }
      );
    }

    if (parsed.data.courseId) {
      const course = await prisma.course.findFirst({
        where: { id: parsed.data.courseId, isActive: true },
        select: { id: true },
      });
      if (!course) {
        return NextResponse.json({ error: "Selected course is invalid or inactive." }, { status: 400 });
      }
    }

    if (parsed.data.assignedInstructorId) {
      const inst = await prisma.instructorProfile.findFirst({
        where: { id: parsed.data.assignedInstructorId, isActive: true },
        select: { id: true },
      });
      if (!inst) {
        return NextResponse.json(
          { error: "Selected instructor is invalid or inactive." },
          { status: 400 }
        );
      }
    }

    const passwordHash = await hashPassword(temporaryPassword);

    const created = await prisma.user.create({
      data: {
        email,
        userCode: studentCode,
        phone: parsed.data.phone.trim(),
        passwordHash,
        fullName: parsed.data.fullName.trim(),
        role: "STUDENT",
        mustChangePassword: true,
        isActive: true,
        studentProfile: {
          create: {
            studentCode,
            status: parsed.data.status,
            address: parsed.data.address?.trim() || null,
            emergencyContact: parsed.data.emergencyContact?.trim() || null,
            learnerLicenceNumber: parsed.data.learnerLicenceNumber?.trim().toUpperCase() || null,
            drivingLicenceNumber: parsed.data.drivingLicenceNumber?.trim().toUpperCase() || null,
            courseId: parsed.data.courseId || null,
            assignedInstructorId: parsed.data.assignedInstructorId || null,
            approvedAt: parsed.data.status !== "PENDING" ? new Date() : null,
            approvedById: parsed.data.status !== "PENDING" ? session.userId : null,
          },
        },
      },
      include: {
        studentProfile: {
          include: {
            course: true,
            assignedInstructor: { include: { user: { select: { fullName: true } } } },
          },
        },
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_STUDENT",
      entityType: "StudentProfile",
      entityId: created.studentProfile?.id,
      details: {
        studentCode,
        fullName: created.fullName,
        status: parsed.data.status,
      },
    });

    await dispatchNotification({
      userId: created.id,
      title: "Veena Driving School Portal Account Created",
      message: `Your student account (${studentCode}) has been set up by the office. Please update your temporary password from your profile.`,
      type: "SYSTEM",
      linkUrl: "/student/profile",
    });

    return NextResponse.json(
      {
        student: created.studentProfile,
        credentials: {
          userCode: studentCode,
          email: created.email,
          temporaryPassword,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
