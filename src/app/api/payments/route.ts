import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";

const createPaymentSchema = z.object({
  studentId: z.string(),
  amountPaid: z.number().int().positive(),
  totalCourseFee: z.number().int().positive(),
  paymentMethod: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CARD", "ONLINE_GATEWAY"]),
  transactionRef: z.string().optional(),
  status: z.enum(["PAID", "PARTIAL", "PENDING", "REFUNDED"]),
  notes: z.string().optional(),
  isRefund: z.boolean().default(false),
  parentPaymentId: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    // Security: Instructors are strictly excluded from payment records
    const session = await requireRole(["ADMIN", "STUDENT"]);
    const url = new URL(req.url);
    const pageParam = url.searchParams.get("page");
    const limitParam = url.searchParams.get("limit") ?? url.searchParams.get("pageSize");
    const statusParam = url.searchParams.get("status") ?? "";
    const search = url.searchParams.get("search")?.trim() ?? "";

    const isPaginated = pageParam !== null;
    const page = Math.max(1, Number(pageParam ?? "1") || 1);
    const limit = Math.min(200, Math.max(1, Number(limitParam ?? (isPaginated ? "50" : "200")) || 200));

    let whereScope: Record<string, unknown> = {};
    if (session.role === "STUDENT") {
      if (!session.studentProfile?.id) {
        return NextResponse.json({
          payments: [],
          pagination: { page: 1, pageSize: limit, total: 0, totalPages: 1 },
        });
      }
      whereScope = { studentId: session.studentProfile.id };
    }

    const where = {
      ...whereScope,
      ...(statusParam ? { status: statusParam as never } : {}),
      ...(search && session.role === "ADMIN"
        ? {
            OR: [
              { receiptNumber: { contains: search, mode: "insensitive" as const } },
              { transactionRef: { contains: search, mode: "insensitive" as const } },
              { guestName: { contains: search, mode: "insensitive" as const } },
              { student: { studentCode: { contains: search, mode: "insensitive" as const } } },
              { student: { user: { fullName: { contains: search, mode: "insensitive" as const } } } },
            ],
          }
        : {}),
    };

    const [total, payments] = await Promise.all([
      isPaginated ? prisma.paymentRecord.count({ where }) : Promise.resolve(0),
      prisma.paymentRecord.findMany({
        where,
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              user: { select: { fullName: true, phone: true } },
              course: { select: { name: true, feeAmount: true } },
            },
          },
          booking: { select: { id: true, bookingCode: true, status: true } },
          recordedBy: { select: { fullName: true } },
        },
        orderBy: { paymentDate: "desc" },
        ...(isPaginated ? { skip: (page - 1) * limit, take: limit } : { take: limit }),
      }),
    ]);

    const normalizedPayments = payments.map((p) => ({
      ...p,
      student: p.student ?? {
        id: "",
        studentCode: "GUEST",
        user: { fullName: p.guestName ?? "Guest Visitor", phone: p.guestPhone ?? "" },
        course: null,
      },
      recordedBy: p.recordedBy ?? { fullName: "Guest Self-Checkout" },
    }));

    const effectiveTotal = isPaginated ? total : normalizedPayments.length;
    return NextResponse.json({
      payments: normalizedPayments,
      pagination: {
        page,
        pageSize: limit,
        total: effectiveTotal,
        totalPages: Math.max(1, Math.ceil(effectiveTotal / limit)),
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
    const parsed = createPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const studentExists = await prisma.studentProfile.findUnique({
      where: { id: parsed.data.studentId },
      select: { id: true },
    });
    if (!studentExists) {
      return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
    }

    const trimmedRef = parsed.data.transactionRef?.trim() || null;
    if (trimmedRef && !parsed.data.isRefund) {
      const duplicateRef = await prisma.paymentRecord.findFirst({
        where: { transactionRef: trimmedRef, isRefund: false },
        select: { receiptNumber: true },
      });
      if (duplicateRef) {
        return NextResponse.json(
          { error: `Duplicate transaction reference (${trimmedRef}) already recorded on receipt ${duplicateRef.receiptNumber}.` },
          { status: 409 }
        );
      }
    }

    const receiptNumber = generateShortCode("VDS-RCP");

    // Auditable append-only ledger: never overwrite historical transactions
    const payment = await prisma.paymentRecord.create({
      data: {
        receiptNumber,
        studentId: parsed.data.studentId,
        amountPaid: parsed.data.amountPaid,
        totalCourseFee: parsed.data.totalCourseFee,
        paymentMethod: parsed.data.paymentMethod,
        transactionRef: trimmedRef,
        status: parsed.data.isRefund ? "REFUNDED" : parsed.data.status,
        recordedById: session.userId,
        notes: parsed.data.notes ?? null,
        isRefund: parsed.data.isRefund,
        parentPaymentId: parsed.data.parentPaymentId ?? null,
      },
      include: {
        student: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: parsed.data.isRefund ? "PAYMENT_REFUND_RECORDED" : "PAYMENT_RECORDED",
      entityType: "PaymentRecord",
      entityId: payment.id,
      details: {
        receiptNumber,
        amountPaid: payment.amountPaid,
        paymentMethod: payment.paymentMethod,
        isRefund: payment.isRefund,
      },
    });

    if (payment.student?.user?.id) {
      await dispatchNotification({
        userId: payment.student.user.id,
        title: payment.isRefund ? `Refund Processed (${receiptNumber})` : `Payment Recorded (${receiptNumber})`,
        message: `${payment.isRefund ? "Refund" : "Payment"} of INR ${payment.amountPaid} via ${payment.paymentMethod} has been recorded.`,
        type: "PAYMENT",
        linkUrl: "/student/payments",
      });
    }

    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const verifyPaymentSchema = z.object({
  paymentId: z.string().min(1),
  status: z.enum(["PAID", "PARTIAL", "PENDING", "REFUNDED"]),
  confirmBooking: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json().catch(() => null);
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment update payload." }, { status: 400 });
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.paymentRecord.findUnique({
        where: { id: parsed.data.paymentId },
        include: { booking: { select: { id: true, status: true, bookingCode: true } } },
      });
      if (!existing) {
        return { error: "Payment record not found.", status: 404 as const };
      }

      if (
        parsed.data.confirmBooking !== false &&
        parsed.data.status === "PAID" &&
        existing.booking &&
        existing.booking.status === "CANCELLED"
      ) {
        return {
          error: `Booking ${existing.booking.bookingCode} is already cancelled and cannot be confirmed.`,
          status: 409 as const,
        };
      }

      const updated = await tx.paymentRecord.update({
        where: { id: existing.id },
        data: {
          status: parsed.data.status,
          recordedById: existing.recordedById ?? session.userId,
        },
      });

      if (
        parsed.data.confirmBooking !== false &&
        parsed.data.status === "PAID" &&
        existing.booking &&
        existing.booking.status === "PENDING"
      ) {
        await tx.booking.update({
          where: { id: existing.booking.id },
          data: { status: "CONFIRMED" },
        });
      }

      return { updated };
    });

    if ("error" in txResult) {
      return NextResponse.json({ error: txResult.error }, { status: txResult.status });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PAYMENT_STATUS_VERIFIED",
      entityType: "PaymentRecord",
      entityId: txResult.updated.id,
      details: { receiptNumber: txResult.updated.receiptNumber, status: txResult.updated.status },
    });

    return NextResponse.json({ payment: txResult.updated });
  } catch (err) {
    return handleApiError(err);
  }
}
