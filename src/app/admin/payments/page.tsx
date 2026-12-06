"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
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

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [students, setStudents] = useState<Array<{ id: string; user: { fullName: string }; course?: { feeAmount: number } | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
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

  const fetchPaymentsAndStudents = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([fetch("/api/payments"), fetch("/api/admin/students")]);
    if (!pRes.ok) throw new Error("Failed to fetch payments.");
    const paymentList = ((await pRes.json()) as { payments: PaymentRow[] }).payments;
    const studentList = sRes.ok ? ((await sRes.json()) as { students: typeof students }).students : null;
    return { paymentList, studentList };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { paymentList, studentList } = await fetchPaymentsAndStudents();
      setPayments(paymentList);
      if (studentList) setStudents(studentList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchPaymentsAndStudents]);

  useEffect(() => {
    let active = true;
    fetchPaymentsAndStudents()
      .then(({ paymentList, studentList }) => {
        if (!active) return;
        setPayments(paymentList);
        if (studentList) setStudents(studentList);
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
  }, [fetchPaymentsAndStudents]);

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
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
      load();
    } else {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setSubmitError(errJson.error ?? "Failed to record payment.");
    }
  }

  const netRevenue = payments.reduce((sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Payments & Financial Ledger</h1>
          <p className="text-sm text-[#4E607A]">
            Auditable append-only payment & refund history. Net Revenue: INR {netRevenue.toLocaleString("en-IN")}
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
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
        </div>
      </div>

      {submitError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37]">
          {submitError}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleRecord} className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                {s.user.fullName}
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
          <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
            Save Entry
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
                    <td className="py-3 px-4 text-[#4E607A]">{new Date(p.paymentDate).toLocaleDateString()}</td>
                    <td className="py-3 px-4 text-[#4E607A]">{p.recordedBy.fullName}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.status} />
                    </td>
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
