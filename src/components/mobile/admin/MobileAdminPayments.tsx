"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgePercent, Download, Plus, Ticket } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import {
  applyStudentDiscount,
  createVoucher,
  fetchVouchersAndDiscounts,
  toggleVoucherActive,
} from "@/lib/portal/payments";
import type { DiscountRecordItem, VoucherItem } from "@/lib/portal/types";

interface PaymentRow {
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
  student: { id: string; studentCode: string; user: { fullName: string } };
  recordedBy: { fullName: string };
}

interface StudentOption {
  id: string;
  studentCode: string;
  user: { fullName: string };
  course?: { feeAmount: number } | null;
}

export function MobileAdminPayments() {
  const [tab, setTab] = useState<"ledger" | "vouchers">("ledger");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [discounts, setDiscounts] = useState<DiscountRecordItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [voucherSheetOpen, setVoucherSheetOpen] = useState(false);
  const [discountSheetOpen, setDiscountSheetOpen] = useState(false);

  const [form, setForm] = useState({
    studentId: "",
    amountPaid: 5000,
    totalCourseFee: 8500,
    paymentMethod: "CASH",
    transactionRef: "",
    status: "PARTIAL",
    notes: "",
    isRefund: false,
  });

  const [voucherForm, setVoucherForm] = useState({
    code: "",
    title: "",
    description: "",
    discountType: "FIXED" as "FIXED" | "PERCENTAGE",
    discountValue: 500,
    minCourseFee: 0,
    maxUses: "",
    validUntil: "",
  });

  const [discountForm, setDiscountForm] = useState({
    studentId: "",
    voucherCode: "",
    reason: "",
    discountAmount: 500,
  });

  const fetchAll = useCallback(async () => {
    const [pRes, sRes, voucherData] = await Promise.all([
      fetch("/api/payments"),
      fetch("/api/admin/students?minimal=1"),
      fetchVouchersAndDiscounts().catch(() => ({ vouchers: [], discounts: [] })),
    ]);
    if (!pRes.ok) throw new Error("Failed to fetch payments.");
    const paymentList = ((await pRes.json()) as { payments: PaymentRow[] }).payments;
    const studentList = sRes.ok
      ? ((await sRes.json()) as { students: StudentOption[] }).students
      : [];
    return {
      paymentList,
      studentList,
      voucherList: voucherData.vouchers,
      discountList: voucherData.discounts,
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAll();
      setPayments(res.paymentList);
      setStudents(res.studentList);
      setVouchers(res.voucherList);
      setDiscounts(res.discountList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading payments");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  const refreshPayments = useCallback(async () => {
    const pRes = await fetch("/api/payments");
    if (pRes.ok) {
      const json = (await pRes.json()) as { payments: PaymentRow[] };
      setPayments(json.payments);
    }
  }, []);

  const refreshVouchers = useCallback(async () => {
    const voucherData = await fetchVouchersAndDiscounts().catch(() => null);
    if (voucherData) {
      setVouchers(voucherData.vouchers);
      setDiscounts(voucherData.discounts);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setPayments(res.paymentList);
        setStudents(res.studentList);
        setVouchers(res.voucherList);
        setDiscounts(res.discountList);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading payments");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amountPaid: Number(form.amountPaid),
          totalCourseFee: Number(form.totalCourseFee),
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setSubmitError(errJson.error ?? "Failed to record payment.");
        return;
      }
      setPaymentSheetOpen(false);
      setSubmitSuccess("Payment entry recorded.");
      await refreshPayments();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateVoucher(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSaving(true);
    try {
      await createVoucher({
        code: voucherForm.code,
        title: voucherForm.title,
        description: voucherForm.description || undefined,
        discountType: voucherForm.discountType,
        discountValue: Number(voucherForm.discountValue),
        minCourseFee: Number(voucherForm.minCourseFee),
        maxUses: voucherForm.maxUses ? Number(voucherForm.maxUses) : null,
        validUntil: voucherForm.validUntil || null,
      });
      setVoucherSheetOpen(false);
      setVoucherForm({
        code: "",
        title: "",
        description: "",
        discountType: "FIXED",
        discountValue: 500,
        minCourseFee: 0,
        maxUses: "",
        validUntil: "",
      });
      setSubmitSuccess("Voucher created.");
      await refreshVouchers();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to create voucher.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleVoucher(v: VoucherItem) {
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      await toggleVoucherActive(v.id, !v.isActive);
      setSubmitSuccess(`Voucher ${v.code} ${!v.isActive ? "activated" : "deactivated"}.`);
      await refreshVouchers();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to toggle voucher.");
    }
  }

  async function handleApplyDiscount(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSaving(true);
    try {
      await applyStudentDiscount({
        studentId: discountForm.studentId,
        voucherCode: discountForm.voucherCode || undefined,
        reason: discountForm.reason,
        discountAmount: Number(discountForm.discountAmount),
      });
      setDiscountSheetOpen(false);
      setDiscountForm({
        studentId: "",
        voucherCode: "",
        reason: "",
        discountAmount: 500,
      });
      setSubmitSuccess("Discount applied to student fee balance.");
      await refreshVouchers();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to apply discount.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="Payments & Vouchers"
        subtitle="Record receipts, refunds, promo codes, and student fee discounts."
        action={
          <div className="flex items-center gap-2 w-full">
            <a
              href="/api/payments/export"
              className="min-h-[42px] px-3.5 veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5 text-[#1E5BB8]" />
              CSV
            </a>
            {tab === "ledger" ? (
              <button
                type="button"
                onClick={() => setPaymentSheetOpen(true)}
                className="flex-1 min-h-[42px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Record Entry
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setVoucherSheetOpen(true)}
                  className="flex-1 min-h-[42px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  New Voucher
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountSheetOpen(true)}
                  className="flex-1 min-h-[42px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <BadgePercent className="h-3.5 w-3.5 text-[#1E5BB8]" />
                  Discount
                </button>
              </>
            )}
          </div>
        }
      />

      {submitError && (
        <div className="rounded-2xl border border-[#EF4444]/25 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
          {submitError}
        </div>
      )}
      {submitSuccess && (
        <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-medium text-[#166534]">
          {submitSuccess}
        </div>
      )}

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "ledger", label: "Ledger", count: payments.length },
          { key: "vouchers", label: "Vouchers & Discounts", count: vouchers.length },
        ]}
      />

      {loading ? (
        <LoadingState label="Loading payments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === "ledger" ? (
        payments.length === 0 ? (
          <EmptyState title="No Payments Recorded" description="Add your first receipt using Record Entry." />
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div key={p.id} className="veena-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-[#1E5BB8]">
                      {p.receiptNumber}
                    </span>
                    <h3 className="text-sm font-semibold text-[#102B50] truncate mt-0.5">
                      {p.student.user.fullName}{" "}
                      <span className="text-xs font-normal text-[#7C8CA3]">
                        ({p.student.studentCode})
                      </span>
                    </h3>
                  </div>
                  <StatusBadge status={p.isRefund ? "REFUNDED" : p.status} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-[#102B50]/[0.06]">
                  <div>
                    <p className="font-semibold text-[#102B50]">
                      {p.isRefund ? "-" : ""}₹{p.amountPaid.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-[#4E607A]">
                      {p.paymentMethod} • Fee ₹{p.totalCourseFee.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-[#7C8CA3]">
                    <p>{new Date(p.paymentDate).toLocaleDateString("en-IN")}</p>
                    <p>By {p.recordedBy.fullName}</p>
                  </div>
                </div>
                {p.notes && (
                  <p className="text-[11px] text-[#4E607A] rounded-xl bg-white/75 px-3 py-1.5">
                    {p.notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
              Active &amp; Archived Vouchers ({vouchers.length})
            </h3>
            {vouchers.length === 0 ? (
              <EmptyState title="No Vouchers" description="Create a promotional voucher code above." />
            ) : (
              vouchers.map((v) => (
                <div key={v.id} className="veena-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#1E5BB8]">{v.code}</span>
                        <StatusBadge status={v.isActive ? "ACTIVE" : "INACTIVE"} />
                      </div>
                      <p className="text-sm font-semibold text-[#102B50] mt-0.5">{v.title}</p>
                      <p className="text-xs text-[#4E607A]">
                        {v.discountType === "PERCENTAGE"
                          ? `${v.discountValue}% off`
                          : `₹${v.discountValue.toLocaleString("en-IN")} off`}
                        {v.minCourseFee > 0 ? ` • Min fee ₹${v.minCourseFee.toLocaleString("en-IN")}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleVoucher(v)}
                      className="min-h-[34px] px-3 veena-btn-secondary text-[11px] font-semibold shrink-0"
                    >
                      {v.isActive ? "Disable" : "Enable"}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#7C8CA3]">
                    Used: {v.usedCount}
                    {v.maxUses ? ` / ${v.maxUses}` : ""}
                    {v.validUntil
                      ? ` • Expires ${new Date(v.validUntil).toLocaleDateString("en-IN")}`
                      : ""}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
              Applied Discounts ({discounts.length})
            </h3>
            {discounts.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No discounts applied yet.</p>
            ) : (
              discounts.map((d) => (
                <div key={d.id} className="veena-card p-3.5 flex items-start justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#102B50]">
                      {d.student?.user.fullName ?? "Student"}
                    </p>
                    <p className="text-[#4E607A]">{d.reason}</p>
                    {d.voucher && (
                      <span className="font-mono text-[11px] text-[#1E5BB8]">{d.voucher.code}</span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-[#16A34A]">
                      -₹{d.discountAmount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[10px] text-[#7C8CA3]">
                      {new Date(d.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Record Payment Sheet */}
      <MobileBottomSheet
        open={paymentSheetOpen}
        onClose={() => setPaymentSheetOpen(false)}
        title="Record Payment / Refund"
      >
        <form onSubmit={handleRecord} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Student</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => {
                const sid = e.target.value;
                const match = students.find((s) => s.id === sid);
                setForm({
                  ...form,
                  studentId: sid,
                  totalCourseFee: match?.course?.feeAmount ?? form.totalCourseFee,
                });
              }}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.fullName} ({s.studentCode})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={form.amountPaid}
                onChange={(e) => setForm({ ...form, amountPaid: Number(e.target.value) })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Course Fee (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={form.totalCourseFee}
                onChange={(e) => setForm({ ...form, totalCourseFee: Number(e.target.value) })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              >
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partial</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Reference / Note</label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional receipt notes or UPI ref"
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#102B50]">
            <input
              type="checkbox"
              checked={form.isRefund}
              onChange={(e) => setForm({ ...form, isRefund: e.target.checked })}
            />
            Record as Refund
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {saving ? "Saving..." : "Save Payment Entry"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Create Voucher Sheet */}
      <MobileBottomSheet
        open={voucherSheetOpen}
        onClose={() => setVoucherSheetOpen(false)}
        title="Create Promo Voucher"
      >
        <form onSubmit={handleCreateVoucher} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Code</label>
              <input
                required
                value={voucherForm.code}
                onChange={(e) => setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })}
                placeholder="VEENA500"
                className="veena-input w-full px-3 py-2.5 text-sm font-mono uppercase min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Title</label>
              <input
                required
                value={voucherForm.title}
                onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                placeholder="Early Bird Offer"
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Type</label>
              <select
                value={voucherForm.discountType}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    discountType: e.target.value as "FIXED" | "PERCENTAGE",
                  })
                }
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              >
                <option value="FIXED">Fixed Amount (₹)</option>
                <option value="PERCENTAGE">Percentage (%)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Value</label>
              <input
                type="number"
                required
                min={1}
                value={voucherForm.discountValue}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, discountValue: Number(e.target.value) })
                }
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Min Fee (₹)</label>
              <input
                type="number"
                min={0}
                value={voucherForm.minCourseFee}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, minCourseFee: Number(e.target.value) })
                }
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Max Uses</label>
              <input
                type="number"
                min={1}
                value={voucherForm.maxUses}
                onChange={(e) => setVoucherForm({ ...voucherForm, maxUses: e.target.value })}
                placeholder="Unlimited"
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {saving ? "Creating..." : "Create Voucher"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Apply Discount Sheet */}
      <MobileBottomSheet
        open={discountSheetOpen}
        onClose={() => setDiscountSheetOpen(false)}
        title="Apply Student Discount"
      >
        <form onSubmit={handleApplyDiscount} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Student</label>
            <select
              required
              value={discountForm.studentId}
              onChange={(e) => setDiscountForm({ ...discountForm, studentId: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            >
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.fullName} ({s.studentCode})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Voucher Code (optional)
              </label>
              <input
                value={discountForm.voucherCode}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, voucherCode: e.target.value.toUpperCase() })
                }
                placeholder="VEENA500"
                className="veena-input w-full px-3 py-2.5 text-sm font-mono uppercase min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={discountForm.discountAmount}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, discountAmount: Number(e.target.value) })
                }
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Reason</label>
            <input
              required
              value={discountForm.reason}
              onChange={(e) => setDiscountForm({ ...discountForm, reason: e.target.value })}
              placeholder="Sibling discount / Promo voucher"
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {saving ? "Applying..." : "Apply Discount"}
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
