"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgePercent, Building2, CreditCard, Ticket } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";
import { computeStudentPaymentSummary } from "@/lib/portal/payments";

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
      voucher?: { code: string; title: string } | null;
    }>;
  };
  paymentConfig?: {
    defaultRegistrationFee: number;
    voucherMinThreshold: number;
    voucherDiscountAmount: number;
  };
}

export function MobileStudentPayments() {
  const [data, setData] = useState<PaymentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/dashboard");
      if (!res.ok) throw new Error("Failed to load payment records.");
      setData((await res.json()) as PaymentPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/student/dashboard")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load payment records.");
        return (await res.json()) as PaymentPayload;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading payment summary..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const cfg = data.paymentConfig ?? {
    defaultRegistrationFee: 12500,
    voucherMinThreshold: 15000,
    voucherDiscountAmount: 1000,
  };
  const baseFee = data.student.course?.feeAmount ?? cfg.defaultRegistrationFee;
  const summary = computeStudentPaymentSummary(baseFee, data.student.payments, data.student.discounts);

  return (
    <div className="space-y-4" data-testid="mobile-student-payments">
      <MobilePageHeader
        title="My Payments"
        subtitle={
          data.student.course
            ? `${data.student.course.name} (${data.student.course.code})`
            : `Registration Fee ₹${cfg.defaultRegistrationFee.toLocaleString("en-IN")}`
        }
        badge={<StatusBadge status={summary.paymentStatus} />}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="veena-card p-3.5">
          <p className="text-[11px] text-[#4E607A]">Course Fee</p>
          <p className="text-lg font-semibold text-[#102B50] mt-0.5">
            ₹{summary.courseFee.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="veena-card p-3.5">
          <p className="text-[11px] text-[#4E607A]">Amount Paid</p>
          <p className="text-lg font-semibold text-[#1E5BB8] mt-0.5">
            ₹{summary.amountPaid.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="veena-card p-3.5">
          <p className="text-[11px] text-[#4E607A]">Discounts</p>
          <p className="text-lg font-semibold text-[#102B50] mt-0.5">
            ₹{summary.discountAmount.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="veena-card p-3.5">
          <p className="text-[11px] text-[#4E607A]">Outstanding</p>
          <p className="text-lg font-semibold text-[#C48A20] mt-0.5">
            ₹{summary.outstandingBalance.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <div className="veena-panel p-3.5 flex items-start gap-2.5 text-xs text-[#4E607A]">
        <Building2 className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
        <p>Office counter receipts (Cash, UPI, Bank Transfer, Card) appear below immediately after recording.</p>
      </div>

      {data.student.discounts.length > 0 && (
        <div className="veena-card p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
            <BadgePercent className="h-4 w-4 text-[#1E5BB8]" />
            <span>Applied Discounts &amp; Vouchers</span>
          </div>
          {data.student.discounts.map((d) => (
            <div
              key={d.id}
              className="rounded-xl bg-[#E6F0FD]/65 border border-[#1E5BB8]/15 p-3 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#102B50] truncate">
                  {d.voucher ? `${d.voucher.code} — ${d.voucher.title}` : d.reason}
                </p>
                <p className="text-[11px] text-[#4E607A]">{new Date(d.createdAt).toLocaleDateString()}</p>
              </div>
              <span className="font-semibold text-[#102B50] shrink-0">
                -₹{d.discountAmount.toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="veena-card p-4 space-y-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#102B50]">
          <Ticket className="h-4 w-4 text-[#1E5BB8]" />
          <span>₹{cfg.voucherMinThreshold.toLocaleString("en-IN")}+ Voucher Rule</span>
        </div>
        <p className="text-[#4E607A]">
          Packages or cumulative payments of ₹{cfg.voucherMinThreshold.toLocaleString("en-IN")}+ qualify
          for an office discount of ₹{cfg.voucherDiscountAmount.toLocaleString("en-IN")}.
        </p>
      </div>

      {data.student.payments.length === 0 ? (
        <EmptyState
          title="No Payment Receipts Yet"
          description="Receipts recorded at the Veena office counter will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {data.student.payments.map((p) => (
            <div key={p.id} className="veena-card p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-8 w-8 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#102B50] truncate">
                      {p.receiptNumber} • {p.paymentMethod}
                    </p>
                    <p className="text-[11px] text-[#4E607A]">
                      {new Date(p.paymentDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-[#102B50]">
                    {p.isRefund ? "-" : ""}₹{p.amountPaid.toLocaleString("en-IN")}
                  </p>
                  <StatusBadge status={p.status} />
                </div>
              </div>
              {(p.transactionRef || p.notes) && (
                <p className="text-[11px] text-[#4E607A] border-t border-[#102B50]/[0.06] pt-1.5">
                  {p.transactionRef ? `Ref: ${p.transactionRef}` : ""}
                  {p.transactionRef && p.notes ? " • " : ""}
                  {p.notes ?? ""}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
