"use client";

import { useEffect, useState } from "react";
import { BadgePercent, Building2, CheckCircle2, Ticket } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface PaymentPayload {
  student: {
    studentCode: string;
    course?: { name: string; code: string; feeAmount: number } | null;
    payments: Array<{
      id: string;
      receiptNumber: string;
      amountPaid: number;
      totalCourseFee: number;
      paymentMethod: string;
      transactionRef?: string | null;
      status: string;
      paymentDate: string;
      isRefund: boolean;
      notes?: string | null;
    }>;
    discounts: Array<{
      id: string;
      reason: string;
      discountAmount: number;
      createdAt: string;
      voucher?: {
        code: string;
        title: string;
        discountType: string;
        discountValue: number;
      } | null;
    }>;
  };
  paymentConfig?: {
    defaultRegistrationFee: number;
    voucherMinThreshold: number;
    voucherDiscountAmount: number;
  };
  activeVouchers?: Array<{
    id: string;
    code: string;
    title: string;
    description?: string | null;
    discountType: string;
    discountValue: number;
    minCourseFee: number;
    validUntil?: string | null;
  }>;
}

export default function StudentPaymentsPage() {
  const [data, setData] = useState<PaymentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchPayments() {
    const res = await fetch("/api/student/dashboard");
    if (!res.ok) throw new Error("Failed to load payment records.");
    return (await res.json()) as PaymentPayload;
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchPayments());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchPayments()
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const cfg = data.paymentConfig ?? {
    defaultRegistrationFee: 12500,
    voucherMinThreshold: 15000,
    voucherDiscountAmount: 1000,
  };

  const baseFee = data.student.course?.feeAmount ?? cfg.defaultRegistrationFee;
  const totalDiscount = data.student.discounts.reduce((s, d) => s + d.discountAmount, 0);
  const amountPayable = Math.max(0, baseFee - totalDiscount);
  const paid = data.student.payments.reduce(
    (sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid),
    0
  );
  const remaining = Math.max(0, amountPayable - paid);
  const overallStatus =
    amountPayable > 0 && remaining === 0 ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING";

  const qualifiesForThresholdVoucher =
    baseFee >= cfg.voucherMinThreshold || paid >= cfg.voucherMinThreshold;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">My Payments &amp; Fee Summary</h1>
          <p className="text-sm text-[#4E607A]">
            {data.student.course
              ? `Course: ${data.student.course.name} (${data.student.course.code})`
              : `Proposed Registration Fee (Configurable): ₹${cfg.defaultRegistrationFee.toLocaleString("en-IN")}`}
          </p>
        </div>
        <StatusBadge status={overallStatus} />
      </div>

      {/* Office Payment Notice */}
      <div className="veena-panel p-4 flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
          <Building2 className="h-4 w-4" />
        </div>
        <div className="text-xs text-[#4E607A]">
          <p className="font-semibold text-[#102B50]">School Office Payment Collection</p>
          <p className="mt-0.5">
            Payments and receipts are recorded by the Veena Driving School office administrator
            (Cash, UPI, Bank Transfer, or Card at the office). Online gateway payments are not
            enabled at this stage.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="veena-card veena-card-hover p-5">
          <p className="text-xs text-[#4E607A]">Amount Payable</p>
          <p className="text-2xl font-light text-[#102B50] mt-1">
            ₹{amountPayable.toLocaleString("en-IN")}
          </p>
          {totalDiscount > 0 && (
            <p className="text-[11px] text-[#1E5BB8] mt-1">
              Includes ₹{totalDiscount.toLocaleString("en-IN")} discount
            </p>
          )}
        </div>
        <div className="veena-card veena-card-hover p-5">
          <p className="text-xs text-[#4E607A]">Amount Paid</p>
          <p className="text-2xl font-light text-[#1E5BB8] mt-1">
            ₹{paid.toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-[#4E607A] mt-1">
            {data.student.payments.length} receipt(s) recorded
          </p>
        </div>
        <div className="veena-card veena-card-hover p-5">
          <p className="text-xs text-[#4E607A]">Outstanding Balance</p>
          <p className="text-2xl font-light text-[#C48A20] mt-1">
            ₹{remaining.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="veena-card veena-card-hover p-5">
          <p className="text-xs text-[#4E607A]">Payment Status</p>
          <div className="mt-2">
            <StatusBadge status={overallStatus} />
          </div>
          <p className="text-[11px] text-[#4E607A] mt-2">
            Base Fee: ₹{baseFee.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Voucher & Discount Information */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 veena-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BadgePercent className="h-4 w-4 text-[#1E5BB8]" />
            <h2 className="text-sm font-semibold text-[#102B50]">Applied Discounts &amp; Vouchers</h2>
          </div>
          {data.student.discounts.length === 0 ? (
            <p className="text-xs text-[#4E607A] py-3">
              No discounts or vouchers have been applied to your account yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.student.discounts.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl bg-[#E6F0FD]/55 border border-[#1E5BB8]/20 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#102B50]">
                      {d.voucher ? `${d.voucher.code} — ${d.voucher.title}` : d.reason}
                    </p>
                    <p className="text-[#4E607A] mt-0.5">
                      {d.reason} • Applied {new Date(d.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="font-semibold text-[#102B50] shrink-0">
                    -₹{d.discountAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 veena-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">
                Voucher Eligibility &amp; Offers
              </h2>
            </div>
            {qualifiesForThresholdVoucher && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#102B50]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Eligible
              </span>
            )}
          </div>

          <div className="rounded-xl bg-white/70 border border-white/90 p-3 text-xs space-y-1">
            <p className="font-semibold text-[#102B50]">
              ₹{cfg.voucherMinThreshold.toLocaleString("en-IN")}+ Package / Payment Voucher Rule
            </p>
            <p className="text-[#4E607A]">
              Purchases or cumulative payments of ₹{cfg.voucherMinThreshold.toLocaleString("en-IN")} or
              more qualify for an office discount of ₹{cfg.voucherDiscountAmount.toLocaleString("en-IN")}{" "}
              (configurable by administrator).
            </p>
          </div>

          {data.activeVouchers && data.activeVouchers.length > 0 && (
            <div className="space-y-2">
              {data.activeVouchers.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl bg-white/60 border border-white/80 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#102B50]">
                      {v.code} • {v.title}
                    </p>
                    <p className="text-[#4E607A]">
                      Min. fee ₹{v.minCourseFee.toLocaleString("en-IN")}
                      {v.description ? ` — ${v.description}` : ""}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] font-semibold shrink-0">
                    {v.discountType === "PERCENTAGE"
                      ? `${v.discountValue}% OFF`
                      : `₹${v.discountValue.toLocaleString("en-IN")} OFF`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Payment History Table */}
      {data.student.payments.length === 0 ? (
        <EmptyState
          title="No Payment Receipts Yet"
          description="Receipts for payments made at the Veena Driving School office will appear here."
        />
      ) : (
        <div className="veena-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#102B50]/[0.06]">
            <h2 className="text-sm font-semibold text-[#102B50]">Payment History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Receipt #</th>
                  <th className="py-3 px-4 font-semibold">Payment Date</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold">Payment Reference</th>
                  <th className="py-3 px-4 font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#102B50]/[0.06]">
                {data.student.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-white/50 transition">
                    <td className="py-3 px-4 font-semibold text-[#102B50]">{p.receiptNumber}</td>
                    <td className="py-3 px-4 text-[#4E607A]">
                      {new Date(p.paymentDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-[#4E607A]">{p.paymentMethod}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#102B50]">
                      {p.transactionRef ?? "Office Counter"}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#102B50]">
                      {p.isRefund ? "-" : ""}₹{p.amountPaid.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-[#4E607A]">{p.notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
