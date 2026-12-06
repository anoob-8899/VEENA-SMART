import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireRole } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createStudentSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8).default("Student@Veena2026"),
  address: z.string().optional(),
  emergencyContact: z.string().optional(),
  learnerLicenceNumber: z.string().optional(),
  drivingLicenceNumber: z.string().optional(),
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
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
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

    let scopedInstructorId = instructorId;
    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({
        where: { userId: session.userId },
      });
      if (!inst) {
        return NextResponse.json({
          students: [],
          pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
        });
      }
      scopedInstructorId = inst.id;
    }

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
          ...(session.role === "ADMIN"
            ? {
                payments: {
                  select: { amountPaid: true, isRefund: true, totalCourseFee: true, status: true },
                  orderBy: { paymentDate: "desc" as const },
                },
                discounts: {
                  select: { discountAmount: true },
                },
              }
            : {}),
        },
        orderBy,
        ...(isPaginated ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      }),
    ]);

    const students = rawStudents.map((stu) => {
      if (session.role !== "ADMIN") {
        return stu;
      }
      const stuWithFinancials = stu as typeof stu & {
        payments?: Array<{ amountPaid: number; isRefund: boolean; totalCourseFee: number; status: string }>;
        discounts?: Array<{ discountAmount: number }>;
      };
      const paymentSummary = computePaymentSummary(
        stu.course?.feeAmount,
        stuWithFinancials.payments ?? [],
        stuWithFinancials.discounts ?? []
      );
      return {
        ...stu,
        payments: undefined,
        discounts: undefined,
        paymentSummary,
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
      return NextResponse.json({ error: "Invalid student payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email already registered." }, { status: 409 });
    }

    const studentCode = generateShortCode("VDS-STU");
    const passwordHash = await hashPassword(parsed.data.password);

    const created = await prisma.user.create({
      data: {
        email,
        phone: parsed.data.phone.trim(),
        passwordHash,
        fullName: parsed.data.fullName.trim(),
        role: "STUDENT",
        studentProfile: {
          create: {
            studentCode,
            status: parsed.data.status,
            address: parsed.data.address ?? null,
            emergencyContact: parsed.data.emergencyContact ?? null,
            learnerLicenceNumber: parsed.data.learnerLicenceNumber ?? null,
            drivingLicenceNumber: parsed.data.drivingLicenceNumber ?? null,
            courseId: parsed.data.courseId || null,
            assignedInstructorId: parsed.data.assignedInstructorId || null,
            approvedAt: parsed.data.status !== "PENDING" ? new Date() : null,
            approvedById: parsed.data.status !== "PENDING" ? session.userId : null,
          },
        },
      },
      include: { studentProfile: true },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_STUDENT",
      entityType: "StudentProfile",
      entityId: created.studentProfile?.id,
      details: { studentCode, fullName: created.fullName },
    });

    return NextResponse.json({ student: created.studentProfile }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
