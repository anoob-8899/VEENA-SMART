import type { DiscountRecordItem, PaymentSummary, VoucherItem } from "./types";

export function computeStudentPaymentSummary(
  baseFee: number,
  payments: Array<{ amountPaid: number; isRefund: boolean }>,
  discounts: Array<{ discountAmount: number }>
): PaymentSummary {
  const totalDiscount = discounts.reduce((s, d) => s + d.discountAmount, 0);
  const netPaid = payments.reduce((s, p) => s + (p.isRefund ? -p.amountPaid : p.amountPaid), 0);
  const outstandingBalance = Math.max(0, baseFee - totalDiscount - netPaid);

  let paymentStatus: PaymentSummary["paymentStatus"] = "N/A";
  if (baseFee > 0) {
    if (outstandingBalance === 0) paymentStatus = "PAID";
    else if (netPaid > 0 || totalDiscount > 0) paymentStatus = "PARTIAL";
    else paymentStatus = "PENDING";
  }

  return {
    courseFee: baseFee,
    amountPaid: netPaid,
    discountAmount: totalDiscount,
    outstandingBalance,
    paymentStatus,
  };
}

export async function fetchVouchersAndDiscounts(): Promise<{
  vouchers: VoucherItem[];
  discounts: DiscountRecordItem[];
}> {
  const res = await fetch("/api/admin/vouchers");
  const json = (await res.json().catch(() => ({}))) as {
    vouchers?: VoucherItem[];
    discounts?: DiscountRecordItem[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to load vouchers.");
  }
  return {
    vouchers: json.vouchers ?? [],
    discounts: json.discounts ?? [],
  };
}

export async function createVoucher(payload: {
  code: string;
  title: string;
  description?: string;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  minCourseFee: number;
  maxUses?: number | null;
  validUntil?: string | null;
}): Promise<VoucherItem> {
  const res = await fetch("/api/admin/vouchers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    voucher?: VoucherItem;
    error?: string;
  };
  if (!res.ok || !json.voucher) {
    throw new Error(json.error ?? "Unable to create voucher.");
  }
  return json.voucher;
}

export async function toggleVoucherActive(id: string, isActive: boolean): Promise<VoucherItem> {
  const res = await fetch("/api/admin/vouchers", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, isActive }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    voucher?: VoucherItem;
    error?: string;
  };
  if (!res.ok || !json.voucher) {
    throw new Error(json.error ?? "Unable to update voucher.");
  }
  return json.voucher;
}

export async function applyStudentDiscount(payload: {
  studentId: string;
  voucherCode?: string;
  reason: string;
  discountAmount: number;
}): Promise<DiscountRecordItem> {
  const res = await fetch("/api/admin/vouchers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "APPLY_DISCOUNT",
      ...payload,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    discount?: DiscountRecordItem;
    error?: string;
  };
  if (!res.ok || !json.discount) {
    throw new Error(json.error ?? "Unable to apply discount.");
  }
  return json.discount;
}
