import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { buildCsvDocument } from "@/lib/csv";

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const payments = await prisma.paymentRecord.findMany({
      include: {
        student: { include: { user: { select: { fullName: true, phone: true } }, course: { select: { name: true } } } },
        recordedBy: { select: { fullName: true } },
      },
      orderBy: { paymentDate: "desc" },
    });

    const headers = [
      "Receipt Number",
      "Payment Date",
      "Student Code",
      "Student Name",
      "Course",
      "Amount (INR)",
      "Total Course Fee (INR)",
      "Method",
      "Transaction Ref",
      "Status",
      "Type",
      "Recorded By",
      "Notes",
    ];

    const rows = payments.map((p) => [
      p.receiptNumber,
      p.paymentDate.toISOString(),
      p.student?.studentCode ?? "GUEST",
      p.student?.user.fullName ?? p.guestName ?? "Guest Visitor",
      p.student?.course?.name ?? (p.isGuest ? "Guest Practice Session" : "Unassigned"),
      p.isRefund ? -p.amountPaid : p.amountPaid,
      p.totalCourseFee,
      p.paymentMethod,
      p.transactionRef ?? "",
      p.status,
      p.isRefund ? "REFUND" : "PAYMENT",
      p.recordedBy?.fullName ?? "Guest Self-Checkout",
      p.notes ?? "",
    ]);

    const csv = buildCsvDocument(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veena-payments-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
