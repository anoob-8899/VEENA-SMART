"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BadgePercent,
  Car,
  ClipboardCheck,
  Copy,
  Edit3,
  KeyRound,
  Phone,
  Plus,
  Power,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { StudentRecordDetail } from "@/components/ui/StudentRecordView";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobileDocumentManager,
  MobilePhotoManager,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import { applyStudentDiscount } from "@/lib/portal/payments";
import { toDateInputValue } from "@/lib/portal/format";

interface InstructorOption {
  id: string;
  label: string;
  isAvailable: boolean;
  isActive: boolean;
}

interface VehicleOption {
  id: string;
  registrationNumber: string;
  makeModel: string;
  status: string;
  isActive: boolean;
}

type DetailTab = "overview" | "documents" | "progress" | "payments" | "sessions";

export function MobileAdminStudentDetail() {
  const params = useParams<{ id: string }>();
  const [student, setStudent] = useState<StudentRecordDetail | null>(null);
  const [instructors, setInstructors] = useState<InstructorOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; label: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    address: "",
    emergencyContact: "",
    dateOfBirth: "",
    learnerLicenceNumber: "",
    learnerLicenceExpiry: "",
    drivingLicenceNumber: "",
    drivingLicenceExpiry: "",
    twoWheelerTestDate: "",
    fourWheelerTestDate: "",
    drivingTestLocation: "",
    notes: "",
  });

  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedBookingId, setSelectedBookingId] = useState("");

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amountPaid: 1000,
    totalCourseFee: 8500,
    paymentMethod: "CASH",
    transactionRef: "",
    status: "PARTIAL",
    notes: "",
  });

  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountForm, setDiscountForm] = useState({
    voucherCode: "",
    reason: "",
    discountAmount: 500,
  });

  const [progressOpen, setProgressOpen] = useState(false);
  const [progressForm, setProgressForm] = useState({
    categoryId: "",
    score: 75,
    status: "IN_PROGRESS",
    remarks: "",
  });

  const [resetOpen, setResetOpen] = useState(false);
  const [resetForm, setResetForm] = useState({ generateTempPassword: true, newPassword: "" });
  const [issuedTempPassword, setIssuedTempPassword] = useState<string | null>(null);
  const [copiedPw, setCopiedPw] = useState(false);

  const fetchAll = useCallback(async () => {
    const [stuRes, instRes, courseRes, vehRes, progRes] = await Promise.all([
      fetch(`/api/admin/students/${params.id}`),
      fetch("/api/admin/instructors"),
      fetch("/api/admin/courses"),
      fetch("/api/admin/vehicles"),
      fetch(`/api/progress?studentId=${params.id}`),
    ]);
    if (!stuRes.ok) throw new Error("Failed to load student record.");
    const stuJson = (await stuRes.json()) as { student: StudentRecordDetail };

    const instList: InstructorOption[] = [];
    if (instRes.ok) {
      const iJson = (await instRes.json()) as {
        instructors: Array<{ id: string; isAvailable: boolean; isActive: boolean; user: { fullName: string } }>;
      };
      for (const i of iJson.instructors) {
        if (i.isActive) {
          instList.push({ id: i.id, label: i.user.fullName, isAvailable: i.isAvailable, isActive: i.isActive });
        }
      }
    }
    const courseList = courseRes.ok
      ? ((await courseRes.json()) as { courses: Array<{ id: string; name: string }> }).courses.map(
          (c) => ({ id: c.id, label: c.name })
        )
      : [];
    const vehList = vehRes.ok
      ? ((await vehRes.json()) as { vehicles: VehicleOption[] }).vehicles.filter((v) => v.isActive)
      : [];
    const catList = progRes.ok
      ? ((await progRes.json()) as { categories: Array<{ id: string; name: string }> }).categories
      : [];

    return { stu: stuJson.student, instList, courseList, vehList, catList };
  }, [params.id]);

  const applyFetched = useCallback(
    (res: {
      stu: StudentRecordDetail;
      instList: InstructorOption[];
      courseList: Array<{ id: string; label: string }>;
      vehList: VehicleOption[];
      catList: Array<{ id: string; name: string }>;
    }) => {
      setStudent(res.stu);
      setInstructors(res.instList);
      setCourses(res.courseList);
      setVehicles(res.vehList);
      setCategories(res.catList);
      if (res.catList[0]) {
        setProgressForm((prev) => (prev.categoryId ? prev : { ...prev, categoryId: res.catList[0].id }));
      }
      setEditForm({
        fullName: res.stu.user.fullName,
        phone: res.stu.user.phone,
        address: res.stu.address ?? "",
        emergencyContact: res.stu.emergencyContact ?? "",
        dateOfBirth: toDateInputValue(res.stu.dateOfBirth),
        learnerLicenceNumber: res.stu.learnerLicenceNumber ?? "",
        learnerLicenceExpiry: toDateInputValue(res.stu.learnerLicenceExpiry),
        drivingLicenceNumber: res.stu.drivingLicenceNumber ?? "",
        drivingLicenceExpiry: toDateInputValue(res.stu.drivingLicenceExpiry),
        twoWheelerTestDate: toDateInputValue(res.stu.twoWheelerTestDate),
        fourWheelerTestDate: toDateInputValue(res.stu.fourWheelerTestDate),
        drivingTestLocation: res.stu.drivingTestLocation ?? "",
        notes: res.stu.notes ?? "",
      });
      setPaymentForm((prev) => ({
        ...prev,
        totalCourseFee:
          res.stu.paymentSummary?.courseFee || res.stu.course?.feeAmount || prev.totalCourseFee,
      }));
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyFetched(await fetchAll());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [applyFetched, fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) applyFetched(res);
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
  }, [applyFetched, fetchAll]);

  async function patchStudent(payload: Record<string, unknown>, successMsg?: string) {
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch(`/api/admin/students/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Update failed.");
      return false;
    }
    if (successMsg) setActionSuccess(successMsg);
    await loadData();
    return true;
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await patchStudent(
      {
        fullName: editForm.fullName,
        phone: editForm.phone,
        address: editForm.address || null,
        emergencyContact: editForm.emergencyContact || null,
        dateOfBirth: editForm.dateOfBirth || null,
        learnerLicenceNumber: editForm.learnerLicenceNumber || null,
        learnerLicenceExpiry: editForm.learnerLicenceExpiry || null,
        drivingLicenceNumber: editForm.drivingLicenceNumber || null,
        drivingLicenceExpiry: editForm.drivingLicenceExpiry || null,
        twoWheelerTestDate: editForm.twoWheelerTestDate || null,
        fourWheelerTestDate: editForm.fourWheelerTestDate || null,
        drivingTestLocation: editForm.drivingTestLocation || null,
        notes: editForm.notes || null,
      },
      "Student profile updated."
    );
    if (ok) setEditOpen(false);
  }

  async function handleAssignVehicle(e: React.FormEvent) {
    e.preventDefault();
    const ok = await patchStudent(
      {
        assignVehicleId: selectedVehicleId || null,
        ...(selectedBookingId ? { bookingId: selectedBookingId } : {}),
      },
      selectedVehicleId ? "Vehicle assigned." : "Vehicle unassigned."
    );
    if (ok) setVehicleOpen(false);
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: params.id,
        amountPaid: Number(paymentForm.amountPaid),
        totalCourseFee: Number(paymentForm.totalCourseFee),
        paymentMethod: paymentForm.paymentMethod,
        transactionRef: paymentForm.transactionRef || undefined,
        status: paymentForm.status,
        notes: paymentForm.notes || undefined,
        isRefund: false,
      }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Failed to record payment.");
      return;
    }
    setPaymentOpen(false);
    setActionSuccess("Office payment recorded.");
    await loadData();
  }

  async function handleApplyDiscount(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    try {
      await applyStudentDiscount({
        studentId: params.id,
        voucherCode: discountForm.voucherCode.trim() || undefined,
        reason: discountForm.reason,
        discountAmount: Number(discountForm.discountAmount),
      });
      setDiscountOpen(false);
      setDiscountForm({ voucherCode: "", reason: "", discountAmount: 500 });
      setActionSuccess("Discount / voucher applied.");
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to apply discount.");
    }
  }

  async function handleSaveProgress(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    const res = await fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: params.id,
        categoryId: progressForm.categoryId,
        score: Number(progressForm.score),
        status: progressForm.status,
        remarks: progressForm.remarks,
      }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Failed to update progress.");
      return;
    }
    setProgressOpen(false);
    setActionSuccess("Skill progress updated.");
    await loadData();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    const res = await fetch(`/api/admin/students/${params.id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        generateTempPassword: resetForm.generateTempPassword,
        newPassword: resetForm.generateTempPassword ? undefined : resetForm.newPassword,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      temporaryPassword?: string;
    };
    if (!res.ok) {
      setActionError(json.error ?? "Failed to reset password.");
      return;
    }
    setIssuedTempPassword(json.temporaryPassword ?? null);
    setResetOpen(false);
    setActionSuccess("Student password reset.");
  }

  if (loading) return <LoadingState label="Loading student record..." />;
  if (error || !student) return <ErrorState message={error ?? "Student not found"} onRetry={loadData} />;

  const upcomingBookings = student.bookings.filter((b) =>
    ["PENDING", "CONFIRMED", "WAITING"].includes(b.status)
  );

  return (
    <div className="space-y-4" data-testid="mobile-admin-student-detail">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50]"
        >
          <ArrowLeft className="h-4 w-4" />
          Students
        </Link>
        <StatusBadge status={student.status} />
      </div>

      {/* Cloudinary Profile Photo Manager (Admin for Student) */}
      <MobilePhotoManager
        role="student"
        studentId={params.id}
        fullName={student.user.fullName}
        avatarUrl={student.user.avatarUrl}
        onChanged={(nextUrl) => {
          setStudent((prev) =>
            prev ? { ...prev, user: { ...prev.user, avatarUrl: nextUrl } } : prev
          );
        }}
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {actionSuccess}
        </div>
      )}

      {issuedTempPassword && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/30 p-3.5 space-y-2 text-xs">
          <p className="font-semibold text-[#102B50]">
            Temp Password: <span className="font-mono text-[#1E5BB8]">{issuedTempPassword}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(issuedTempPassword).then(() => setCopiedPw(true)).catch(() => {});
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
          >
            <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
            {copiedPw ? "Copied" : "Copy"}
          </button>
        </div>
      )}

      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="min-h-[40px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Edit3 className="h-3.5 w-3.5" />
          Edit Profile
        </button>
        <button
          type="button"
          onClick={() => setVehicleOpen(true)}
          className="min-h-[40px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
          Assign Vehicle
        </button>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="min-h-[40px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#1E5BB8]" />
          Reset Password
        </button>
        <button
          type="button"
          onClick={() =>
            patchStudent(
              { isActive: !student.user.isActive },
              student.user.isActive ? "Account deactivated." : "Account activated."
            )
          }
          className="min-h-[40px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Power className="h-3.5 w-3.5 text-[#C84B47]" />
          {student.user.isActive ? "Deactivate" : "Activate"}
        </button>
        <Link
          href={`/admin/attendance?studentId=${encodeURIComponent(student.id)}`}
          className="col-span-2 min-h-[40px] veena-btn-secondary text-xs font-semibold text-[#1E5BB8] inline-flex items-center justify-center gap-1.5"
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
          Open Digital Attendance Card
        </Link>
      </div>

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "overview", label: "Overview" },
          { key: "documents", label: "Documents" },
          { key: "progress", label: "Progress" },
          { key: "payments", label: "Payments" },
          { key: "sessions", label: "Sessions" },
        ]}
      />

      {tab === "overview" && (
        <div className="space-y-3">
          {/* Status / Course / Instructor Controls */}
          <div className="veena-card p-4 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#4E607A] mb-1">
                Account Status
              </label>
              <select
                value={student.status}
                onChange={(e) =>
                  patchStudent({ status: e.target.value }, `Status updated to ${e.target.value}.`)
                }
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              >
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="REJECTED">Rejected</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4E607A] mb-1">
                Assigned Instructor
              </label>
              <select
                value={student.assignedInstructor?.id ?? ""}
                onChange={(e) =>
                  patchStudent(
                    { assignedInstructorId: e.target.value || null },
                    "Instructor assignment updated."
                  )
                }
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              >
                <option value="">Unassigned</option>
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label} ({i.isAvailable ? "Available" : "Unavailable"})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4E607A] mb-1">
                Enrolled Course
              </label>
              <select
                value={student.course?.id ?? ""}
                onChange={(e) =>
                  patchStudent({ courseId: e.target.value || null }, "Course updated.")
                }
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              >
                <option value="">Unassigned</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="veena-card p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#102B50]">{student.studentCode}</span>
              <a
                href={`tel:${student.user.phone}`}
                className="inline-flex items-center gap-1 text-[#1E5BB8] font-semibold"
              >
                <Phone className="h-3.5 w-3.5" />
                {student.user.phone}
              </a>
            </div>
            <p className="text-[#4E607A]">{student.user.email}</p>
            <p className="text-[#4E607A]">Address: {student.address || "Not provided"}</p>
            <p className="text-[#4E607A]">
              LL: {student.learnerLicenceNumber || "—"} • DL: {student.drivingLicenceNumber || "—"}
            </p>
            {student.notes && (
              <p className="rounded-xl bg-[#F0F5FC] p-2.5 text-[#102B50]">{student.notes}</p>
            )}
          </div>
        </div>
      )}

      {tab === "documents" && (
        <MobileDocumentManager
          allowedCategories={["LEARNER_LICENCE", "DRIVING_LICENCE", "OTHER"]}
          studentId={params.id}
          title="Student Private Documents"
        />
      )}

      {tab === "progress" && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setProgressOpen(true)}
            className="w-full min-h-[40px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Award className="h-4 w-4" />
            Update Skill Progress
          </button>
          {student.progressRecords.length === 0 ? (
            <p className="text-xs text-[#4E607A] text-center py-4">No progress recorded yet.</p>
          ) : (
            student.progressRecords.map((p) => (
              <div key={p.id} className="veena-card p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#102B50]">{p.category.name}</span>
                  <StatusBadge status={p.status} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-[#102B50]/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[#1E5BB8]" style={{ width: `${p.score}%` }} />
                  </div>
                  <span className="font-semibold text-[#102B50]">{p.score}%</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "payments" && (
        <div className="space-y-3">
          {student.paymentSummary && (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="veena-card p-3">
                <p className="text-[#4E607A]">Paid</p>
                <p className="text-base font-semibold text-[#1E5BB8]">
                  ₹{student.paymentSummary.amountPaid.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="veena-card p-3">
                <p className="text-[#4E607A]">Outstanding</p>
                <p className="text-base font-semibold text-[#C48A20]">
                  ₹{student.paymentSummary.outstandingBalance.toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentOpen(true)}
              className="min-h-[40px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Record Payment
            </button>
            <button
              type="button"
              onClick={() => setDiscountOpen(true)}
              className="min-h-[40px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <BadgePercent className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Apply Discount
            </button>
          </div>
          {(student.payments ?? []).map((p) => (
            <div key={p.id} className="veena-card p-3.5 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">
                  {p.receiptNumber} • {p.paymentMethod}
                </p>
                <p className="text-[11px] text-[#4E607A]">
                  {new Date(p.paymentDate).toLocaleDateString()}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-[#102B50]">
                  ₹{p.amountPaid.toLocaleString("en-IN")}
                </p>
                <StatusBadge status={p.status} />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "sessions" && (
        <div className="space-y-2.5">
          {student.bookings.map((b) => (
            <div key={b.id} className="veena-card p-3.5 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">
                  {b.sessionType.replace("_", " ")} ({b.bookingCode})
                </p>
                <p className="text-[11px] text-[#4E607A]">
                  {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime}–{b.endTime}
                </p>
              </div>
              <StatusBadge status={b.status} />
            </div>
          ))}
        </div>
      )}

      {/* Edit Profile Sheet */}
      <MobileBottomSheet open={editOpen} onClose={() => setEditOpen(false)} title="Edit Student Profile">
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <input
            required
            placeholder="Full Name"
            value={editForm.fullName}
            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            placeholder="Phone"
            value={editForm.phone}
            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            placeholder="Emergency Contact"
            value={editForm.emergencyContact}
            onChange={(e) => setEditForm({ ...editForm, emergencyContact: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            type="date"
            value={editForm.dateOfBirth}
            onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            placeholder="Address"
            value={editForm.address}
            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="LL Number"
              value={editForm.learnerLicenceNumber}
              onChange={(e) =>
                setEditForm({ ...editForm, learnerLicenceNumber: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm uppercase"
            />
            <input
              type="date"
              value={editForm.learnerLicenceExpiry}
              onChange={(e) =>
                setEditForm({ ...editForm, learnerLicenceExpiry: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="DL Number"
              value={editForm.drivingLicenceNumber}
              onChange={(e) =>
                setEditForm({ ...editForm, drivingLicenceNumber: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm uppercase"
            />
            <input
              type="date"
              value={editForm.drivingLicenceExpiry}
              onChange={(e) =>
                setEditForm({ ...editForm, drivingLicenceExpiry: e.target.value })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-[#4E607A] mb-1">
                2W Official Test Date
              </label>
              <input
                type="date"
                value={editForm.twoWheelerTestDate}
                onChange={(e) =>
                  setEditForm({ ...editForm, twoWheelerTestDate: e.target.value })
                }
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4E607A] mb-1">
                4W Official Test Date
              </label>
              <input
                type="date"
                value={editForm.fourWheelerTestDate}
                onChange={(e) =>
                  setEditForm({ ...editForm, fourWheelerTestDate: e.target.value })
                }
                className="w-full px-3 py-2.5 veena-input text-sm"
              />
            </div>
          </div>
          <input
            placeholder="Official Test Location (optional)"
            value={editForm.drivingTestLocation}
            onChange={(e) =>
              setEditForm({ ...editForm, drivingTestLocation: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <textarea
            rows={2}
            placeholder="Admin notes"
            value={editForm.notes}
            onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Profile Changes
          </button>
        </form>
      </MobileBottomSheet>

      {/* Assign Vehicle Sheet */}
      <MobileBottomSheet open={vehicleOpen} onClose={() => setVehicleOpen(false)} title="Assign Vehicle">
        <form onSubmit={handleAssignVehicle} className="space-y-3">
          <select
            value={selectedBookingId}
            onChange={(e) => setSelectedBookingId(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">All Upcoming Sessions ({upcomingBookings.length})</option>
            {upcomingBookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bookingCode} • {new Date(b.scheduledDate).toLocaleDateString()} {b.startTime}
              </option>
            ))}
          </select>
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Unassign Vehicle</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registrationNumber} — {v.makeModel} ({v.status})
              </option>
            ))}
          </select>
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Apply Vehicle
          </button>
        </form>
      </MobileBottomSheet>

      {/* Record Payment Sheet */}
      <MobileBottomSheet open={paymentOpen} onClose={() => setPaymentOpen(false)} title="Record Office Payment">
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <input
            type="number"
            min={1}
            required
            placeholder="Amount Paid (INR)"
            value={paymentForm.amountPaid}
            onChange={(e) => setPaymentForm({ ...paymentForm, amountPaid: Number(e.target.value) })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            type="number"
            min={1}
            required
            placeholder="Total Course Fee"
            value={paymentForm.totalCourseFee}
            onChange={(e) =>
              setPaymentForm({ ...paymentForm, totalCourseFee: Number(e.target.value) })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={paymentForm.paymentMethod}
              onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CARD">Card</option>
            </select>
            <select
              value={paymentForm.status}
              onChange={(e) => setPaymentForm({ ...paymentForm, status: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>
          <input
            placeholder="Transaction Ref"
            value={paymentForm.transactionRef}
            onChange={(e) => setPaymentForm({ ...paymentForm, transactionRef: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Receipt
          </button>
        </form>
      </MobileBottomSheet>

      {/* Apply Voucher / Discount Sheet */}
      <MobileBottomSheet open={discountOpen} onClose={() => setDiscountOpen(false)} title="Apply Discount / Voucher">
        <form onSubmit={handleApplyDiscount} className="space-y-3">
          <input
            placeholder="Voucher Code (optional)"
            value={discountForm.voucherCode}
            onChange={(e) =>
              setDiscountForm({ ...discountForm, voucherCode: e.target.value.toUpperCase() })
            }
            className="w-full px-3 py-2.5 veena-input text-sm uppercase"
          />
          <input
            required
            minLength={2}
            placeholder="Discount Reason"
            value={discountForm.reason}
            onChange={(e) => setDiscountForm({ ...discountForm, reason: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            type="number"
            required
            min={1}
            placeholder="Discount Amount (INR)"
            value={discountForm.discountAmount}
            onChange={(e) =>
              setDiscountForm({ ...discountForm, discountAmount: Number(e.target.value) })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Apply Discount
          </button>
        </form>
      </MobileBottomSheet>

      {/* Update Skill Progress Sheet */}
      <MobileBottomSheet open={progressOpen} onClose={() => setProgressOpen(false)} title="Update Skill Progress">
        <form onSubmit={handleSaveProgress} className="space-y-3">
          <select
            required
            value={progressForm.categoryId}
            onChange={(e) => setProgressForm({ ...progressForm, categoryId: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={progressForm.score}
            onChange={(e) => setProgressForm({ ...progressForm, score: Number(e.target.value) })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <select
            value={progressForm.status}
            onChange={(e) => setProgressForm({ ...progressForm, status: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="NOT_STARTED">Not Started</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </select>
          <input
            placeholder="Remarks"
            value={progressForm.remarks}
            onChange={(e) => setProgressForm({ ...progressForm, remarks: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Skill Progress
          </button>
        </form>
      </MobileBottomSheet>

      {/* Reset Password Sheet */}
      <MobileBottomSheet open={resetOpen} onClose={() => setResetOpen(false)} title="Reset Student Password">
        <form onSubmit={handleResetPassword} className="space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
            <input
              type="checkbox"
              checked={resetForm.generateTempPassword}
              onChange={(e) =>
                setResetForm({ ...resetForm, generateTempPassword: e.target.checked })
              }
              className="accent-[#1E5BB8]"
            />
            Generate secure temporary password
          </label>
          {!resetForm.generateTempPassword && (
            <input
              type="text"
              required
              minLength={8}
              placeholder="New temporary password"
              value={resetForm.newPassword}
              onChange={(e) => setResetForm({ ...resetForm, newPassword: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          )}
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Confirm Reset
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
