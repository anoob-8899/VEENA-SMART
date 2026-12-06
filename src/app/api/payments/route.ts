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

export async function GET() {
  try {
    // Security: Instructors are strictly excluded from payment records
    const session = await requireRole(["ADMIN", "STUDENT"]);

    let whereScope: Record<string, unknown> = {};
    if (session.role === "STUDENT") {
      const stu = await prisma.studentProfile.findUnique({ where: { userId: session.userId } });
      if (!stu) return NextResponse.json({ payments: [] });
      whereScope = { studentId: stu.id };
    }

    const payments = await prisma.paymentRecord.findMany({
      where: whereScope,
      include: {
        student: {
          include: {
            user: { select: { fullName: true, phone: true } },
            course: { select: { name: true, feeAmount: true } },
          },
        },
        recordedBy: { select: { fullName: true } },
      },
      orderBy: { paymentDate: "desc" },
    });

    return NextResponse.json({ payments });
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

    await dispatchNotification({
      userId: payment.student.user.id,
      title: payment.isRefund ? `Refund Processed (${receiptNumber})` : `Payment Recorded (${receiptNumber})`,
      message: `${payment.isRefund ? "Refund" : "Payment"} of INR ${payment.amountPaid} via ${payment.paymentMethod} has been recorded.`,
      type: "PAYMENT",
      linkUrl: "/student/payments",
    });

    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
