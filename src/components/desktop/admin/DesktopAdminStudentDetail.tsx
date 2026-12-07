"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Car, Check, ClipboardCheck, Copy, Edit3, KeyRound, Plus, Power, Save, X } from "lucide-react";
import { StudentRecordView, type StudentRecordDetail } from "@/components/ui/StudentRecordView";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface InstructorOption {
  id: string;
  label: string;
  isAvailable: boolean;
  isActive: boolean;
  studentCount: number;
}

interface VehicleOption {
  id: string;
  registrationNumber: string;
  makeModel: string;
  status: string;
  isActive: boolean;
}

interface SelectOption {
  id: string;
  label: string;
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function DesktopAdminStudentDetail() {
  const params = useParams<{ id: string }>();
  const [student, setStudent] = useState<StudentRecordDetail | null>(null);
  const [instructors, setInstructors] = useState<InstructorOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [courses, setCourses] = useState<SelectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [showEdit, setShowEdit] = useState(false);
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
    avatarUrl: "",
    notes: "",
  });

  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetPasswordForm, setResetPasswordForm] = useState({
    newPassword: "",
    generateTempPassword: true,
  });
  const [issuedTempPassword, setIssuedTempPassword] = useState<string | null>(null);
  const [copiedPw, setCopiedPw] = useState(false);

  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedBookingId, setSelectedBookingId] = useState("");

  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amountPaid: 1000,
    totalCourseFee: 8500,
    paymentMethod: "CASH",
    transactionRef: "",
    status: "PARTIAL",
    notes: "",
  });

  const fetchAll = useCallback(async () => {
    const [stuRes, instRes, courseRes, vehRes] = await Promise.all([
      fetch(`/api/admin/students/${params.id}`),
      fetch("/api/admin/instructors"),
      fetch("/api/admin/courses"),
      fetch("/api/admin/vehicles"),
    ]);
    if (!stuRes.ok) throw new Error("Failed to load student record.");
    const stuJson = (await stuRes.json()) as { student: StudentRecordDetail };

    const instList: InstructorOption[] = [];
    if (instRes.ok) {
      const iJson = (await instRes.json()) as {
        instructors: Array<{
          id: string;
          isAvailable: boolean;
          isActive: boolean;
          user: { fullName: string };
          _count?: { students: number };
        }>;
      };
      for (const i of iJson.instructors) {
        if (i.isActive) {
          instList.push({
            id: i.id,
            label: i.user.fullName,
            isAvailable: i.isAvailable,
            isActive: i.isActive,
            studentCount: i._count?.students ?? 0,
          });
        }
      }
    }

    const courseList: SelectOption[] = [];
    if (courseRes.ok) {
      const cJson = (await courseRes.json()) as { courses: Array<{ id: string; name: string }> };
      for (const c of cJson.courses) {
        courseList.push({ id: c.id, label: c.name });
      }
    }

    const vehList: VehicleOption[] = [];
    if (vehRes.ok) {
      const vJson = (await vehRes.json()) as { vehicles: VehicleOption[] };
      for (const v of vJson.vehicles) {
        if (v.isActive) vehList.push(v);
      }
    }

    return { stu: stuJson.student, instList, courseList, vehList };
  }, [params.id]);

  const applyFetched = useCallback(
    (res: {
      stu: StudentRecordDetail;
      instList: InstructorOption[];
      courseList: SelectOption[];
      vehList: VehicleOption[];
    }) => {
      setStudent(res.stu);
      setInstructors(res.instList);
      setCourses(res.courseList);
      setVehicles(res.vehList);
      setEditForm({
        fullName: res.stu.user.fullName,
        phone: res.stu.user.phone,
        address: res.stu.address ?? "",
        emergencyContact: res.stu.emergencyContact ?? "",
        dateOfBirth: toDateInput(res.stu.dateOfBirth),
        learnerLicenceNumber: res.stu.learnerLicenceNumber ?? "",
        learnerLicenceExpiry: toDateInput(res.stu.learnerLicenceExpiry),
        drivingLicenceNumber: res.stu.drivingLicenceNumber ?? "",
        drivingLicenceExpiry: toDateInput(res.stu.drivingLicenceExpiry),
        twoWheelerTestDate: toDateInput(res.stu.twoWheelerTestDate),
        fourWheelerTestDate: toDateInput(res.stu.fourWheelerTestDate),
        drivingTestLocation: res.stu.drivingTestLocation ?? "",
        avatarUrl: res.stu.user.avatarUrl ?? "",
        notes: res.stu.notes ?? "",
      });
      setPaymentForm((prev) => ({
        ...prev,
        totalCourseFee: res.stu.paymentSummary?.courseFee || res.stu.course?.feeAmount || prev.totalCourseFee,
      }));
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAll();
      applyFetched(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading student");
    } finally {
      setLoading(false);
    }
  }, [fetchAll, applyFetched]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) {
          applyFetched(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading student");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll, applyFetched]);

  async function patchStudent(payload: Record<string, unknown>, successMsg?: string) {
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch(`/api/admin/students/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Update failed.");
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
        avatarUrl: editForm.avatarUrl || null,
        notes: editForm.notes || null,
      },
      "Student profile updated."
    );
    if (ok) setShowEdit(false);
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await patchStudent(
      { action: "REJECT", rejectedReason: rejectReason },
      "Student registration rejected."
    );
    if (ok) {
      setShowReject(false);
      setRejectReason("");
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setIssuedTempPassword(null);
    setCopiedPw(false);

    const res = await fetch(`/api/admin/students/${params.id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        generateTempPassword: resetPasswordForm.generateTempPassword,
        newPassword: resetPasswordForm.generateTempPassword
          ? undefined
          : resetPasswordForm.newPassword,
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
    setShowResetPassword(false);
    setResetPasswordForm({ newPassword: "", generateTempPassword: true });
    setActionSuccess("Student password reset and active sessions invalidated.");
  }

  async function handleAssignVehicle(e: React.FormEvent) {
    e.preventDefault();
    await patchStudent(
      {
        assignVehicleId: selectedVehicleId || null,
        ...(selectedBookingId ? { bookingId: selectedBookingId } : {}),
      },
      selectedVehicleId ? "Vehicle assigned to upcoming session(s)." : "Vehicle unassigned."
    );
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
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
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Failed to record payment.");
      return;
    }
    setShowPaymentForm(false);
    setPaymentForm((prev) => ({ ...prev, transactionRef: "", notes: "" }));
    setActionSuccess("Office payment recorded and receipt generated.");
    await loadData();
  }

  if (loading) return <LoadingState label="Loading student record..." />;
  if (error || !student) return <ErrorState message={error ?? "Student not found"} onRetry={loadData} />;

  const upcomingBookings = student.bookings.filter((b) =>
    ["PENDING", "CONFIRMED", "WAITING"].includes(b.status)
  );

  return (
    <StudentRecordView
      student={student}
      backHref="/admin/students"
      canViewPayments={true}
      actionSlot={
        <div className="flex flex-wrap items-center gap-2">
          {student.status === "PENDING" && (
            <>
              <button
                type="button"
                onClick={() => patchStudent({ action: "APPROVE" }, "Student approved.")}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white transition"
              >
                <Check className="h-3.5 w-3.5" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => setShowReject((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50/90 text-[#C84B47] text-xs font-semibold hover:bg-red-100 transition"
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </button>
            </>
          )}

          <select
            value={student.status}
            onChange={(e) => patchStudent({ status: e.target.value }, `Status set to ${e.target.value}.`)}
            className="px-3 py-2 veena-input text-xs font-semibold"
            aria-label="Student status"
          >
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="ACTIVE">Active</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <select
            value={student.assignedInstructor?.id ?? ""}
            onChange={(e) =>
              patchStudent(
                { assignedInstructorId: e.target.value || null },
                e.target.value ? "Instructor assigned." : "Instructor unassigned."
              )
            }
            className="px-3 py-2 veena-input text-xs font-semibold"
            aria-label="Assigned instructor"
          >
            <option value="">Assign Instructor...</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label} ({i.isAvailable ? "Available" : "Unavailable"} • {i.studentCount} students)
              </option>
            ))}
          </select>

          <select
            value={student.course?.id ?? ""}
            onChange={(e) =>
              patchStudent({ courseId: e.target.value || null }, "Course assignment updated.")
            }
            className="px-3 py-2 veena-input text-xs font-semibold"
            aria-label="Assigned course"
          >
            <option value="">Assign Course...</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              patchStudent(
                { isActive: !student.user.isActive },
                student.user.isActive ? "Account access deactivated." : "Account access activated."
              )
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
              student.user.isActive
                ? "veena-btn-secondary text-[#B83B37]"
                : "bg-[#E6F0FD] text-[#102B50]"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {student.user.isActive ? "Deactivate Access" : "Activate Access"}
          </button>

          <button
            type="button"
            onClick={() => setShowResetPassword((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 veena-btn-secondary text-xs font-semibold text-[#102B50]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Reset Password
          </button>

          <Link
            href={`/admin/attendance?studentId=${encodeURIComponent(student.id)}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Attendance Card
          </Link>

          <button
            type="button"
            onClick={() => setShowEdit((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 veena-btn-primary text-xs font-semibold"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Profile
          </button>
        </div>
      }
      extraPanel={
        <div className="space-y-4">
          {actionError && (
            <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37] flex items-center justify-between">
              <span>{actionError}</span>
              <button type="button" onClick={() => setActionError(null)} className="underline">
                Dismiss
              </button>
            </div>
          )}
          {actionSuccess && (
            <div className="rounded-2xl bg-[#E6F0FD]/80 border border-[#1E5BB8]/25 px-4 py-3 text-xs font-semibold text-[#102B50] flex items-center justify-between">
              <span>{actionSuccess}</span>
              <button type="button" onClick={() => setActionSuccess(null)} className="underline">
                Dismiss
              </button>
            </div>
          )}

          {issuedTempPassword && (
            <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-[#102B50]">
                  New Temporary Password for {student.studentCode}:{" "}
                  <span className="font-mono text-[#1E5BB8]">{issuedTempPassword}</span>
                </p>
                <p className="text-[#4E607A] mt-0.5">
                  Shown once. All older portal sessions for this student have been signed out.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedTempPassword).then(() => setCopiedPw(true)).catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
              >
                <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
                {copiedPw ? "Copied" : "Copy"}
              </button>
            </div>
          )}

          {showResetPassword && (
            <form onSubmit={handleResetPassword} className="veena-card p-5 space-y-3 border-[#1E5BB8]/25">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#102B50]">
                  Reset Student Password ({student.studentCode})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowResetPassword(false)}
                  className="text-xs text-[#4E607A]"
                >
                  Cancel
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetPasswordForm.generateTempPassword}
                  onChange={(e) =>
                    setResetPasswordForm({
                      ...resetPasswordForm,
                      generateTempPassword: e.target.checked,
                    })
                  }
                  className="accent-[#1E5BB8]"
                />
                Generate secure random temporary password
              </label>
              {!resetPasswordForm.generateTempPassword && (
                <input
                  type="text"
                  required
                  minLength={8}
                  placeholder="Enter new temporary password (min 8 chars, letters + numbers)"
                  value={resetPasswordForm.newPassword}
                  onChange={(e) =>
                    setResetPasswordForm({ ...resetPasswordForm, newPassword: e.target.value })
                  }
                  className="w-full sm:max-w-sm px-3.5 py-2 veena-input text-sm"
                />
              )}
              <div>
                <button
                  type="submit"
                  className="px-4 py-2 veena-btn-primary text-xs font-semibold"
                >
                  Confirm Password Reset
                </button>
              </div>
            </form>
          )}

          {showReject && (
            <form onSubmit={handleRejectSubmit} className="veena-card p-5 space-y-3 border-red-200/80">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#102B50]">Reject Registration</h3>
                <button
                  type="button"
                  onClick={() => setShowReject(false)}
                  className="text-xs text-[#4E607A]"
                >
                  Cancel
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  required
                  minLength={3}
                  placeholder="Enter rejection reason..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="flex-1 px-3.5 py-2 veena-input text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#C84B47] text-white text-xs font-semibold"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          )}

          {/* Vehicle Assignment Bar */}
          <form
            onSubmit={handleAssignVehicle}
            className="veena-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
              <Car className="h-4 w-4 text-[#1E5BB8]" />
              <span>Assign / Change Training Vehicle</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedBookingId}
                onChange={(e) => setSelectedBookingId(e.target.value)}
                className="px-3 py-2 veena-input text-xs"
                aria-label="Target booking"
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
                className="px-3 py-2 veena-input text-xs"
                aria-label="Vehicle selection"
              >
                <option value="">Unassign Vehicle</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} — {v.makeModel} ({v.status})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 veena-btn-primary text-xs font-semibold"
              >
                Apply Vehicle
              </button>
            </div>
          </form>

          {showEdit && (
            <form onSubmit={handleSaveEdit} className="veena-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#102B50]">Edit Student Profile & Licences</h3>
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  className="text-xs text-[#4E607A] hover:text-[#102B50]"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Full Name</label>
                  <input
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Phone</label>
                  <input
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Emergency Contact</label>
                  <input
                    value={editForm.emergencyContact}
                    onChange={(e) => setEditForm({ ...editForm, emergencyContact: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={editForm.dateOfBirth}
                    onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#102B50] mb-1">Address</label>
                  <input
                    value={editForm.address}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Learner&apos;s Licence No.</label>
                  <input
                    value={editForm.learnerLicenceNumber}
                    onChange={(e) => setEditForm({ ...editForm, learnerLicenceNumber: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Learner&apos;s Licence Expiry</label>
                  <input
                    type="date"
                    value={editForm.learnerLicenceExpiry}
                    onChange={(e) => setEditForm({ ...editForm, learnerLicenceExpiry: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Profile Photo URL</label>
                  <input
                    value={editForm.avatarUrl}
                    onChange={(e) => setEditForm({ ...editForm, avatarUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Driving Licence No.</label>
                  <input
                    value={editForm.drivingLicenceNumber}
                    onChange={(e) => setEditForm({ ...editForm, drivingLicenceNumber: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Driving Licence Expiry</label>
                  <input
                    type="date"
                    value={editForm.drivingLicenceExpiry}
                    onChange={(e) => setEditForm({ ...editForm, drivingLicenceExpiry: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Two-Wheeler Test Date</label>
                  <input
                    type="date"
                    value={editForm.twoWheelerTestDate}
                    onChange={(e) => setEditForm({ ...editForm, twoWheelerTestDate: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Four-Wheeler Test Date</label>
                  <input
                    type="date"
                    value={editForm.fourWheelerTestDate}
                    onChange={(e) => setEditForm({ ...editForm, fourWheelerTestDate: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Official Test Location</label>
                  <input
                    placeholder="e.g. Changanassery RTO Ground"
                    value={editForm.drivingTestLocation}
                    onChange={(e) => setEditForm({ ...editForm, drivingTestLocation: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102B50] mb-1">Admin Notes</label>
                  <input
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    className="w-full px-3 py-2 veena-input text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 veena-btn-primary text-xs font-semibold"
              >
                <Save className="h-4 w-4" />
                Save Profile Changes
              </button>
            </form>
          )}
        </div>
      }
      paymentActionSlot={
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowPaymentForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Record Office Payment
            </button>
          </div>

          {showPaymentForm && (
            <form
              onSubmit={handleRecordPayment}
              className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
            >
              <input
                type="number"
                min={1}
                required
                placeholder="Amount Paid (INR)"
                value={paymentForm.amountPaid}
                onChange={(e) => setPaymentForm({ ...paymentForm, amountPaid: Number(e.target.value) })}
                className="px-3 py-2 veena-input text-xs"
              />
              <input
                type="number"
                min={1}
                required
                placeholder="Total Course Fee"
                value={paymentForm.totalCourseFee}
                onChange={(e) => setPaymentForm({ ...paymentForm, totalCourseFee: Number(e.target.value) })}
                className="px-3 py-2 veena-input text-xs"
              />
              <select
                value={paymentForm.paymentMethod}
                onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                className="px-3 py-2 veena-input text-xs"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
              <select
                value={paymentForm.status}
                onChange={(e) => setPaymentForm({ ...paymentForm, status: e.target.value })}
                className="px-3 py-2 veena-input text-xs"
              >
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
              </select>
              <input
                placeholder="Transaction Ref"
                value={paymentForm.transactionRef}
                onChange={(e) => setPaymentForm({ ...paymentForm, transactionRef: e.target.value })}
                className="px-3 py-2 veena-input text-xs"
              />
              <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
                Save Receipt
              </button>
            </form>
          )}
        </div>
      }
    />
  );
}
