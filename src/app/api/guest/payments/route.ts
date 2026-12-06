import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateShortCode } from "@/lib/codes";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";
import { dispatchNotification } from "@/lib/integrations/notifications";

const guestPaymentSchema = z.object({
  bookingCode: z.string().trim().min(4).max(40),
  guestPhone: z.string().trim().min(8).max(20),
  amountPaid: z.number().int().positive(),
  paymentMethod: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CARD", "ONLINE_GATEWAY"]),
  transactionRef: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(300).optional(),
});

function normalizePhoneTail(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`guest-pay:${ip}`, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many payment submissions. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = guestPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment details.", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const gateway = getPaymentGatewayStatus();
    if (!gateway.supportedMethods.includes(parsed.data.paymentMethod)) {
      return NextResponse.json(
        { error: "Selected payment method is not currently enabled." },
        { status: 400 }
      );
    }

    const trimmedRef = parsed.data.transactionRef?.trim() || null;
    if (parsed.data.paymentMethod !== "CASH" && !trimmedRef) {
      return NextResponse.json(
        { error: "Transaction / UPI reference number is required for digital payments." },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findFirst({
      where: {
        bookingCode: parsed.data.bookingCode.toUpperCase(),
        isGuest: true,
      },
      include: {
        payments: {
          where: { isRefund: false, status: { in: ["PAID", "PENDING"] } },
          select: { id: true, receiptNumber: true, status: true },
        },
      },
    });

    if (
      !booking ||
      normalizePhoneTail(booking.guestPhone ?? "") !== normalizePhoneTail(parsed.data.guestPhone)
    ) {
      return NextResponse.json(
        { error: "Booking reference not found or phone number does not match." },
        { status: 404 }
      );
    }

    if (booking.status === "CANCELLED") {
      return NextResponse.json({ error: "Cannot submit payment for a cancelled booking." }, { status: 400 });
    }

    if (booking.payments.length > 0) {
      return NextResponse.json(
        {
          error: `A payment (${booking.payments[0].receiptNumber}, ${booking.payments[0].status}) already exists for this booking.`,
        },
        { status: 409 }
      );
    }

    if (trimmedRef) {
      const duplicateRef = await prisma.paymentRecord.findFirst({
        where: { transactionRef: trimmedRef, isRefund: false },
        select: { receiptNumber: true },
      });
      if (duplicateRef) {
        return NextResponse.json(
          { error: `Duplicate transaction reference (${trimmedRef}) is already recorded.` },
          { status: 409 }
        );
      }
    }

    const receiptNumber = generateShortCode("VDS-RCP");

    // Preserve payment verification workflow: office admin verifies and marks PAID
    const payment = await prisma.paymentRecord.create({
      data: {
        receiptNumber,
        studentId: null,
        bookingId: booking.id,
        isGuest: true,
        guestName: booking.guestName,
        guestPhone: booking.guestPhone,
        guestEmail: booking.guestEmail,
        amountPaid: parsed.data.amountPaid,
        totalCourseFee: parsed.data.amountPaid,
        paymentMethod: parsed.data.paymentMethod,
        transactionRef: trimmedRef,
        status: "PENDING",
        recordedById: null,
        notes: parsed.data.notes?.trim() || `Guest booking payment for ${booking.bookingCode}`,
        isRefund: false,
      },
      select: {
        id: true,
        receiptNumber: true,
        amountPaid: true,
        paymentMethod: true,
        transactionRef: true,
        status: true,
        paymentDate: true,
      },
    });

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    for (const admin of admins) {
      await dispatchNotification({
        userId: admin.id,
        title: `Guest Payment Pending Verification (${receiptNumber})`,
        message: `${booking.guestName ?? "Guest"} submitted INR ${payment.amountPaid} via ${payment.paymentMethod} for booking ${booking.bookingCode}.`,
        type: "PAYMENT",
        linkUrl: "/admin/payments",
      });
    }

    return NextResponse.json({ payment, bookingCode: booking.bookingCode }, { status: 201 });
  } catch (err) {
    console.error("[Guest Payment Error]", err);
    return NextResponse.json({ error: "Unable to record guest payment." }, { status: 500 });
  }
}
