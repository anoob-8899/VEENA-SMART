"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgePercent, Download, Plus, Ticket } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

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

interface VoucherRow {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  discountType: "FIXED" | "PERCENTAGE";
  discountValue: number;
  minCourseFee: number;
  maxUses?: number | null;
  usedCount: number;
  validUntil?: string | null;
  isActive: boolean;
}

interface DiscountRow {
  id: string;
  reason: string;
  discountAmount: number;
  createdAt: string;
  student: { studentCode: string; user: { fullName: string } };
  voucher?: { code: string; title: string } | null;
  appliedBy: { fullName: string };
}

export function DesktopAdminPayments() {
  const [tab, setTab] = useState<"ledger" | "vouchers">("ledger");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [discounts, setDiscounts] = useState<DiscountRow[]>([]);
  const [students, setStudents] = useState<
    Array<{ id: string; studentCode: string; user: { fullName: string }; course?: { feeAmount: number } | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [creatingVoucher, setCreatingVoucher] = useState(false);
  const [togglingVoucherId, setTogglingVoucherId] = useState<string | null>(null);
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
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
    const [pRes, sRes, vRes] = await Promise.all([
      fetch("/api/payments"),
      fetch("/api/admin/students?minimal=1"),
      fetch("/api/admin/vouchers"),
    ]);
    if (!pRes.ok) throw new Error("Failed to fetch payments.");
    const paymentList = ((await pRes.json()) as { payments: PaymentRow[] }).payments;
    const studentList = sRes.ok ? ((await sRes.json()) as { students: typeof students }).students : [];
    const voucherData = vRes.ok
      ? ((await vRes.json()) as { vouchers: VoucherRow[]; discounts: DiscountRow[] })
      : { vouchers: [], discounts: [] };
    return {
      paymentList,
      studentList,
      voucherList: voucherData.vouchers ?? [],
      discountList: voucherData.discounts ?? [],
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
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
    const vRes = await fetch("/api/admin/vouchers");
    if (vRes.ok) {
      const json = (await vRes.json()) as { vouchers: VoucherRow[]; discounts: DiscountRow[] };
      setVouchers(json.vouchers ?? []);
      setDiscounts(json.discounts ?? []);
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
        if (active) setError(err instanceof Error ? err.message : "Error");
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
    setSavingPayment(true);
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
      if (res.ok) {
        setShowAdd(false);
        setSubmitSuccess("Payment entry recorded.");
        await refreshPayments();
      } else {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setSubmitError(errJson.error ?? "Failed to record payment.");
      }
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleCreateVoucher(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setCreatingVoucher(true);
    try {
      const res = await fetch("/api/admin/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: voucherForm.code,
          title: voucherForm.title,
          description: voucherForm.description || undefined,
          discountType: voucherForm.discountType,
          discountValue: Number(voucherForm.discountValue),
          minCourseFee: Number(voucherForm.minCourseFee),
          maxUses: voucherForm.maxUses ? Number(voucherForm.maxUses) : null,
          validUntil: voucherForm.validUntil || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSubmitError(json.error ?? "Failed to create voucher.");
        return;
      }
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
      setSubmitSuccess("Discount voucher created.");
      await refreshVouchers();
    } finally {
      setCreatingVoucher(false);
    }
  }

  async function toggleVoucher(v: VoucherRow) {
    setSubmitError(null);
    setTogglingVoucherId(v.id);
    try {
      const res = await fetch("/api/admin/vouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: v.id, isActive: !v.isActive }),
      });
      if (!res.ok) {
        setSubmitError("Unable to update voucher status.");
        return;
      }
      await refreshVouchers();
    } finally {
      setTogglingVoucherId(null);
    }
  }

  async function handleApplyDiscount(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setApplyingDiscount(true);
    try {
      const res = await fetch("/api/admin/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPLY_DISCOUNT",
          studentId: discountForm.studentId,
          voucherCode: discountForm.voucherCode || undefined,
          reason: discountForm.reason,
          discountAmount: Number(discountForm.discountAmount),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSubmitError(json.error ?? "Failed to apply discount.");
        return;
      }
      setDiscountForm({ studentId: "", voucherCode: "", reason: "", discountAmount: 500 });
      setSubmitSuccess("Discount applied to student account.");
      await refreshVouchers();
    } finally {
      setApplyingDiscount(false);
    }
  }

  async function verifyPayment(paymentId: string) {
    setSubmitError(null);
    setSubmitSuccess(null);
    setVerifyingId(paymentId);
    try {
      const res = await fetch("/api/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, status: "PAID", confirmBooking: true }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setSubmitError(json.error ?? "Unable to verify payment.");
        return;
      }
      setSubmitSuccess("Payment verified and linked booking confirmed.");
      await refreshPayments();
    } finally {
      setVerifyingId(null);
    }
  }

  const netRevenue = payments.reduce((sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Payments, Vouchers &amp; Discounts</h1>
          <p className="text-sm text-[#4E607A]">
            Auditable append-only payment ledger and office discount vouchers. Net Revenue: INR{" "}
            {netRevenue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/payments/export"
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-secondary text-xs font-semibold"
          >
            <Download className="h-4 w-4 text-[#1E5BB8]" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => {
              setTab("ledger");
              setShowAdd((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("ledger")}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
            tab === "ledger"
              ? "bg-[#1E5BB8] text-white shadow-xs"
              : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
          }`}
        >
          Payment Ledger ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("vouchers")}
          className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
            tab === "vouchers"
              ? "bg-[#1E5BB8] text-white shadow-xs"
              : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
          }`}
        >
          Vouchers &amp; Discounts ({vouchers.length})
        </button>
      </div>

      {submitError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37]">
          {submitError}
        </div>
      )}
      {submitSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-4 py-3 text-xs font-semibold text-[#102B50]">
          {submitSuccess}
        </div>
      )}

      {tab === "ledger" ? (
        <>
          {showAdd && (
            <form
              onSubmit={handleRecord}
              className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <select
                required
                value={form.studentId}
                onChange={(e) => {
                  const stu = students.find((s) => s.id === e.target.value);
                  setForm({
                    ...form,
                    studentId: e.target.value,
                    totalCourseFee: stu?.course?.feeAmount ?? form.totalCourseFee,
                  });
                }}
                className="px-3 py-2 veena-input text-sm"
              >
                <option value="">Select Student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.fullName} ({s.studentCode})
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min={1}
                placeholder="Amount (INR)"
                value={form.amountPaid}
                onChange={(e) => setForm({ ...form, amountPaid: Number(e.target.value) })}
                className="px-3 py-2 veena-input text-sm"
              />
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              >
                <option value="CASH">Cash (Office)</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              >
                <option value="PAID">Paid in Full</option>
                <option value="PARTIAL">Partial</option>
                <option value="PENDING">Pending</option>
              </select>
              <input
                placeholder="Transaction Ref"
                value={form.transactionRef}
                onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              />
              <input
                placeholder="Notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="px-3 py-2 veena-input text-sm"
              />
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] px-3 py-2">
                <input
                  type="checkbox"
                  checked={form.isRefund}
                  onChange={(e) => setForm({ ...form, isRefund: e.target.checked })}
                  className="accent-[#1E5BB8]"
                />
                Record as Refund
              </label>
              <button
                type="submit"
                disabled={savingPayment}
                className="px-4 py-2 veena-btn-primary text-xs font-semibold disabled:opacity-60"
              >
                {savingPayment ? "Saving..." : "Save Entry"}
              </button>
            </form>
          )}

          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : payments.length === 0 ? (
            <EmptyState title="No Payment Records" description="Record an office payment above." />
          ) : (
            <div className="veena-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Receipt</th>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Method</th>
                      <th className="py-3 px-4 font-semibold">Amount</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Recorded By</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#102B50]/[0.06]">
                    {payments.map((p) => (
                      <tr key={p.id} className="hover:bg-white/50 transition">
                        <td className="py-3 px-4 font-semibold text-[#102B50]">{p.receiptNumber}</td>
                        <td className="py-3 px-4 text-[#102B50]">
                          {p.student.user.fullName}{" "}
                          <span className="text-[#4E607A]">({p.student.studentCode})</span>
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">{p.paymentMethod}</td>
                        <td className="py-3 px-4 font-semibold text-[#102B50]">
                          {p.isRefund ? "-" : ""}INR {p.amountPaid.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">
                          {new Date(p.paymentDate).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">{p.recordedBy.fullName}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <StatusBadge status={p.status} />
                            {p.status === "PENDING" && (
                              <button
                                type="button"
                                disabled={verifyingId === p.id}
                                onClick={() => verifyPayment(p.id)}
                                className="px-2 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] font-semibold hover:bg-[#d7e8fc] disabled:opacity-60 transition"
                              >
                                {verifyingId === p.id ? "Verifying..." : "Verify & Mark Paid"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Create Voucher */}
            <form onSubmit={handleCreateVoucher} className="veena-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-[#1E5BB8]" />
                <h2 className="text-sm font-semibold text-[#102B50]">Create Discount Voucher</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  required
                  placeholder="Voucher Code (e.g. VEENA-500)"
                  value={voucherForm.code}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
                  }
                  className="px-3 py-2 veena-input uppercase"
                />
                <input
                  required
                  placeholder="Title"
                  value={voucherForm.title}
                  onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                  className="px-3 py-2 veena-input"
                />
                <select
                  value={voucherForm.discountType}
                  onChange={(e) =>
                    setVoucherForm({
                      ...voucherForm,
                      discountType: e.target.value as "FIXED" | "PERCENTAGE",
                    })
                  }
                  className="px-3 py-2 veena-input"
                >
                  <option value="FIXED">Fixed Amount (INR)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Value"
                  value={voucherForm.discountValue}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, discountValue: Number(e.target.value) })
                  }
                  className="px-3 py-2 veena-input"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Min Course Fee (INR)"
                  value={voucherForm.minCourseFee}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, minCourseFee: Number(e.target.value) })
                  }
                  className="px-3 py-2 veena-input"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Max Uses (optional)"
                  value={voucherForm.maxUses}
                  onChange={(e) => setVoucherForm({ ...voucherForm, maxUses: e.target.value })}
                  className="px-3 py-2 veena-input"
                />
                <input
                  type="date"
                  value={voucherForm.validUntil}
                  onChange={(e) => setVoucherForm({ ...voucherForm, validUntil: e.target.value })}
                  className="px-3 py-2 veena-input"
                />
                <input
                  placeholder="Description (optional)"
                  value={voucherForm.description}
                  onChange={(e) => setVoucherForm({ ...voucherForm, description: e.target.value })}
                  className="px-3 py-2 veena-input"
                />
              </div>
              <button
                type="submit"
                disabled={creatingVoucher}
                className="px-4 py-2 veena-btn-primary text-xs font-semibold disabled:opacity-60"
              >
                {creatingVoucher ? "Creating..." : "Create Voucher"}
              </button>
            </form>

            {/* Apply Discount to Student */}
            <form onSubmit={handleApplyDiscount} className="veena-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BadgePercent className="h-4 w-4 text-[#1E5BB8]" />
                <h2 className="text-sm font-semibold text-[#102B50]">
                  Apply Discount / Redeem Voucher for Student
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <select
                  required
                  value={discountForm.studentId}
                  onChange={(e) => setDiscountForm({ ...discountForm, studentId: e.target.value })}
                  className="px-3 py-2 veena-input"
                >
                  <option value="">Select Student...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.user.fullName} ({s.studentCode})
                    </option>
                  ))}
                </select>
                <select
                  value={discountForm.voucherCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    const v = vouchers.find((item) => item.code === code);
                    setDiscountForm({
                      ...discountForm,
                      voucherCode: code,
                      reason: v ? v.title : discountForm.reason,
                      discountAmount:
                        v && v.discountType === "FIXED"
                          ? v.discountValue
                          : discountForm.discountAmount,
                    });
                  }}
                  className="px-3 py-2 veena-input"
                >
                  <option value="">Manual Office Discount (No Voucher)</option>
                  {vouchers
                    .filter((v) => v.isActive)
                    .map((v) => (
                      <option key={v.id} value={v.code}>
                        {v.code} — {v.title}
                      </option>
                    ))}
                </select>
                <input
                  required
                  placeholder="Discount Reason"
                  value={discountForm.reason}
                  onChange={(e) => setDiscountForm({ ...discountForm, reason: e.target.value })}
                  className="px-3 py-2 veena-input"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Discount Amount (INR)"
                  value={discountForm.discountAmount}
                  onChange={(e) =>
                    setDiscountForm({ ...discountForm, discountAmount: Number(e.target.value) })
                  }
                  className="px-3 py-2 veena-input"
                />
              </div>
              <button
                type="submit"
                disabled={applyingDiscount}
                className="px-4 py-2 veena-btn-primary text-xs font-semibold disabled:opacity-60"
              >
                {applyingDiscount ? "Applying..." : "Apply Discount"}
              </button>
            </form>
          </div>

          {/* Vouchers Table */}
          <div className="veena-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#102B50]/[0.06] bg-[#F0F5FC]/80">
              <h2 className="text-sm font-semibold text-[#102B50]">Configured Vouchers</h2>
            </div>
            {vouchers.length === 0 ? (
              <p className="p-6 text-xs text-center text-[#4E607A]">No vouchers configured yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#102B50]/[0.06] text-[#4E607A]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Code</th>
                      <th className="py-3 px-4 font-semibold">Title</th>
                      <th className="py-3 px-4 font-semibold">Value</th>
                      <th className="py-3 px-4 font-semibold">Min Fee</th>
                      <th className="py-3 px-4 font-semibold">Usage</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#102B50]/[0.06]">
                    {vouchers.map((v) => (
                      <tr key={v.id} className="hover:bg-white/50 transition">
                        <td className="py-3 px-4 font-mono font-semibold text-[#102B50]">{v.code}</td>
                        <td className="py-3 px-4 text-[#102B50]">{v.title}</td>
                        <td className="py-3 px-4 font-semibold text-[#1E5BB8]">
                          {v.discountType === "PERCENTAGE"
                            ? `${v.discountValue}%`
                            : `INR ${v.discountValue.toLocaleString("en-IN")}`}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">
                          INR {v.minCourseFee.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">
                          {v.usedCount}
                          {v.maxUses ? ` / ${v.maxUses}` : ""}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={v.isActive ? "ACTIVE" : "INACTIVE"} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={togglingVoucherId === v.id}
                            onClick={() => toggleVoucher(v)}
                            className="px-3 py-1 veena-btn-secondary text-xs font-semibold disabled:opacity-60"
                          >
                            {togglingVoucherId === v.id
                              ? "Updating..."
                              : v.isActive
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Applied Discounts Table */}
          <div className="veena-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#102B50]/[0.06] bg-[#F0F5FC]/80">
              <h2 className="text-sm font-semibold text-[#102B50]">Applied Student Discounts</h2>
            </div>
            {discounts.length === 0 ? (
              <p className="p-6 text-xs text-center text-[#4E607A]">No discounts applied yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#102B50]/[0.06] text-[#4E607A]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Voucher / Reason</th>
                      <th className="py-3 px-4 font-semibold">Amount</th>
                      <th className="py-3 px-4 font-semibold">Applied By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#102B50]/[0.06]">
                    {discounts.map((d) => (
                      <tr key={d.id} className="hover:bg-white/50 transition">
                        <td className="py-3 px-4 text-[#4E607A]">
                          {new Date(d.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#102B50]">
                          {d.student.user.fullName} ({d.student.studentCode})
                        </td>
                        <td className="py-3 px-4 text-[#102B50]">
                          {d.voucher ? `${d.voucher.code} — ` : ""}
                          {d.reason}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#1E5BB8]">
                          -INR {d.discountAmount.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">{d.appliedBy.fullName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
