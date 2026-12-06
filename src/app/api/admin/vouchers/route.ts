import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createVoucherSchema = z.object({
  code: z.string().min(3).max(40),
  title: z.string().min(2).max(120),
  description: z.string().optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().int().positive(),
  minCourseFee: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().nullable().optional(),
  validUntil: z.string().nullable().optional(),
});

const applyDiscountSchema = z.object({
  action: z.literal("APPLY_DISCOUNT"),
  studentId: z.string(),
  paymentId: z.string().optional(),
  voucherCode: z.string().optional(),
  reason: z.string().min(2),
  discountAmount: z.number().int().positive(),
});

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const [vouchers, discounts] = await Promise.all([
      prisma.voucher.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.discountRecord.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          voucher: { select: { code: true, title: true } },
          appliedBy: { select: { fullName: true } },
        },
      }),
    ]);
    return NextResponse.json({ vouchers, discounts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();

    if (body?.action === "APPLY_DISCOUNT") {
      const parsed = applyDiscountSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid discount payload", issues: parsed.error.flatten() }, { status: 400 });
      }

      const student = await prisma.studentProfile.findUnique({
        where: { id: parsed.data.studentId },
        select: { id: true, course: { select: { feeAmount: true } } },
      });
      if (!student) {
        return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
      }

      const txResult = await prisma.$transaction(
        async (tx) => {
          let voucherId: string | null = null;
          const finalDiscountAmount = parsed.data.discountAmount;

          if (parsed.data.voucherCode) {
            const now = new Date();
            const voucher = await tx.voucher.findUnique({
              where: { code: parsed.data.voucherCode.toUpperCase().trim() },
            });
            if (!voucher || !voucher.isActive) {
              return { error: "Voucher is invalid or inactive.", status: 400 as const };
            }
            if (voucher.validFrom > now) {
              return { error: "Voucher is not yet active.", status: 400 as const };
            }
            if (voucher.validUntil && voucher.validUntil < now) {
              return { error: "Voucher has expired.", status: 400 as const };
            }
            const courseFee = student.course?.feeAmount ?? 0;
            if (voucher.minCourseFee > 0 && courseFee < voucher.minCourseFee) {
              return {
                error: `Voucher requires a minimum course fee of INR ${voucher.minCourseFee}.`,
                status: 400 as const,
              };
            }
            if (voucher.maxUses !== null && voucher.usedCount >= voucher.maxUses) {
              return { error: "Voucher usage limit reached.", status: 400 as const };
            }

            const alreadyRedeemed = await tx.discountRecord.findFirst({
              where: { studentId: parsed.data.studentId, voucherId: voucher.id },
              select: { id: true },
            });
            if (alreadyRedeemed) {
              return { error: "This student has already redeemed this voucher.", status: 409 as const };
            }

            const maxAllowed =
              voucher.discountType === "FIXED"
                ? voucher.discountValue
                : courseFee > 0
                  ? Math.round((courseFee * voucher.discountValue) / 100)
                  : parsed.data.discountAmount;
            if (finalDiscountAmount > maxAllowed) {
              return {
                error: `Discount amount (INR ${finalDiscountAmount}) exceeds voucher maximum (INR ${maxAllowed}).`,
                status: 400 as const,
              };
            }

            voucherId = voucher.id;
            await tx.voucher.update({
              where: { id: voucherId },
              data: { usedCount: { increment: 1 } },
            });
          }

          const discount = await tx.discountRecord.create({
            data: {
              studentId: parsed.data.studentId,
              paymentId: parsed.data.paymentId ?? null,
              voucherId,
              reason: parsed.data.reason.trim(),
              discountAmount: finalDiscountAmount,
              appliedById: session.userId,
            },
          });

          return { discount };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );

      if ("error" in txResult) {
        return NextResponse.json({ error: txResult.error }, { status: txResult.status });
      }
      const discount = txResult.discount;

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "DISCOUNT_APPLIED",
        entityType: "DiscountRecord",
        entityId: discount.id,
        details: {
          studentId: parsed.data.studentId,
          discountAmount: parsed.data.discountAmount,
          voucherCode: parsed.data.voucherCode,
        },
      });

      return NextResponse.json({ discount }, { status: 201 });
    }

    const parsed = createVoucherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid voucher payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const code = parsed.data.code.toUpperCase().trim();
    const existing = await prisma.voucher.findUnique({ where: { code } });
    if (existing) {
      return NextResponse.json({ error: "Voucher code already exists." }, { status: 409 });
    }

    const voucher = await prisma.voucher.create({
      data: {
        code,
        title: parsed.data.title.trim(),
        description: parsed.data.description?.trim() ?? null,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minCourseFee: parsed.data.minCourseFee,
        maxUses: parsed.data.maxUses ?? null,
        validUntil: parsed.data.validUntil ? new Date(parsed.data.validUntil) : null,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "VOUCHER_CREATED",
      entityType: "Voucher",
      entityId: voucher.id,
      details: { code: voucher.code, discountType: voucher.discountType, discountValue: voucher.discountValue },
    });

    return NextResponse.json({ voucher }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateVoucherSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().max(300).nullable().optional(),
  maxUses: z.number().int().positive().nullable().optional(),
  validUntil: z.string().nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = updateVoucherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid voucher update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.voucher.findUnique({ where: { id: parsed.data.id } });
    if (!existing) {
      return NextResponse.json({ error: "Voucher not found." }, { status: 404 });
    }

    const voucher = await prisma.voucher.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description?.trim() || null }
          : {}),
        ...(parsed.data.maxUses !== undefined ? { maxUses: parsed.data.maxUses } : {}),
        ...(parsed.data.validUntil !== undefined
          ? { validUntil: parsed.data.validUntil ? new Date(parsed.data.validUntil) : null }
          : {}),
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "VOUCHER_UPDATED",
      entityType: "Voucher",
      entityId: voucher.id,
      details: parsed.data,
    });

    return NextResponse.json({ voucher });
  } catch (err) {
    return handleApiError(err);
  }
}
