"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobileBottomSheet, MobilePageHeader } from "@/components/mobile/MobilePrimitives";
import { getInitials } from "@/lib/portal/format";

interface StudentRow {
  id: string;
  studentCode: string;
  status: string;
  registrationDate: string;
  user: {
    fullName: string;
    email: string;
    phone: string;
    avatarUrl?: string | null;
    isActive: boolean;
  };
  course?: { id: string; name: string } | null;
  assignedInstructor?: { id: string; user: { fullName: string } } | null;
  paymentSummary?: {
    outstandingBalance: number;
    paymentStatus: string;
  };
}

interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function MobileAdminStudents() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; name: string }>>([]);
  const [instructors, setInstructors] = useState<
    Array<{ id: string; instructorCode: string; user: { fullName: string }; isActive: boolean }>
  >([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newStudent, setNewStudent] = useState({
    fullName: "",
    email: "",
    phone: "",
    studentCode: "",
    password: "",
    generateTempPassword: true,
    status: "ACTIVE" as "ACTIVE" | "APPROVED" | "PENDING",
    address: "",
    courseId: "",
    assignedInstructorId: "",
  });
  const [issuedCreds, setIssuedCreds] = useState<{
    fullName: string;
    userCode: string;
    email: string;
    temporaryPassword: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const fetchStudentsData = useCallback(async () => {
    const params = new URLSearchParams();
    if (appliedSearch) params.set("search", appliedSearch);
    if (statusFilter) params.set("status", statusFilter);
    if (courseFilter) params.set("courseId", courseFilter);
    params.set("sortBy", "registrationDate");
    params.set("sortDir", "desc");
    params.set("page", String(page));
    params.set("pageSize", "10");

    const res = await fetch(`/api/admin/students?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to fetch students.");
    return (await res.json()) as { students: StudentRow[]; pagination: PaginationMeta };
  }, [appliedSearch, statusFilter, courseFilter, page]);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchStudentsData();
      setStudents(data.students);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchStudentsData]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/courses").then((r) => (r.ok ? r.json() : { courses: [] })),
      fetch("/api/admin/instructors").then((r) => (r.ok ? r.json() : { instructors: [] })),
    ])
      .then(
        ([cJson, iJson]: [
          { courses?: Array<{ id: string; name: string }> },
          {
            instructors?: Array<{
              id: string;
              instructorCode: string;
              user: { fullName: string };
              isActive: boolean;
            }>;
          },
        ]) => {
          if (!active) return;
          setCourses(cJson.courses ?? []);
          setInstructors((iJson.instructors ?? []).filter((i) => i.isActive));
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchStudentsData()
      .then((data) => {
        if (!active) return;
        setStudents(data.students);
        if (data.pagination) setPagination(data.pagination);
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
  }, [fetchStudentsData]);

  async function approveStudent(id: string) {
    setActionError(null);
    const res = await fetch(`/api/admin/students/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "APPROVE" }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Failed to approve student.");
      return;
    }
    await loadStudents();
  }

  async function submitReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionError(null);
    const res = await fetch(`/api/admin/students/${rejectTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REJECT", rejectedReason: rejectReason }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Failed to reject student.");
      return;
    }
    setRejectTarget(null);
    setRejectReason("");
    await loadStudents();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setIssuedCreds(null);
    setCopiedCreds(false);
    setCreating(true);
    try {
      const createdName = newStudent.fullName.trim();
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: createdName,
          email: newStudent.email,
          phone: newStudent.phone,
          studentCode: newStudent.studentCode.trim() || undefined,
          password: newStudent.generateTempPassword ? undefined : newStudent.password,
          generateTempPassword: newStudent.generateTempPassword,
          status: newStudent.status,
          address: newStudent.address || undefined,
          courseId: newStudent.courseId || undefined,
          assignedInstructorId: newStudent.assignedInstructorId || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        credentials?: { userCode: string; email: string; temporaryPassword: string };
      };
      if (!res.ok) {
        setActionError(json.error ?? "Failed to create student.");
        return;
      }
      if (json.credentials) {
        setIssuedCreds({ fullName: createdName, ...json.credentials });
      }
      setCreateOpen(false);
      setNewStudent({
        fullName: "",
        email: "",
        phone: "",
        studentCode: "",
        password: "",
        generateTempPassword: true,
        status: "ACTIVE",
        address: "",
        courseId: "",
        assignedInstructorId: "",
      });
      await loadStudents();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="mobile-admin-students">
      <MobilePageHeader
        title="Student Directory"
        subtitle={`${pagination.total} student records`}
        action={
          <div className="space-y-2 w-full">
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setCreateOpen(true);
              }}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Register New Student
            </button>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
                <input
                  type="search"
                  placeholder="Name, code, phone, licence..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setPage(1);
                      setAppliedSearch(search);
                    }
                  }}
                  className="w-full pl-9 pr-3 py-2 veena-input text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setAppliedSearch(search);
                }}
                className="min-h-[38px] px-3 veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
              >
                Go
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-label="Filter students"
                className="min-h-[38px] px-3 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#1E5BB8]" />
              </button>
            </div>
          </div>
        }
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}

      {issuedCreds && (
        <div className="veena-panel p-4 border-[#1E5BB8]/30 bg-[#E6F0FD]/80 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#102B50] inline-flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-[#1E5BB8]" />
              {issuedCreds.fullName} Created
            </span>
            <button type="button" onClick={() => setIssuedCreds(null)} className="text-[#4E607A]">
              Close
            </button>
          </div>
          <p className="font-mono text-[#102B50]">
            ID: {issuedCreds.userCode} • PW: <span className="text-[#1E5BB8]">{issuedCreds.temporaryPassword}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard
                ?.writeText(
                  `User ID: ${issuedCreds.userCode}\nEmail: ${issuedCreds.email}\nTemporary Password: ${issuedCreds.temporaryPassword}`
                )
                .then(() => setCopiedCreds(true))
                .catch(() => {});
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
          >
            <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
            {copiedCreds ? "Copied!" : "Copy Credentials"}
          </button>
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading students..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadStudents} />
      ) : students.length === 0 ? (
        <EmptyState title="No Students Found" description="Adjust filters or register a new student." />
      ) : (
        <div className="space-y-3">
          {students.map((stu) => (
            <div key={stu.id} className="veena-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  {stu.user.avatarUrl ? (
                    <div
                      className="h-10 w-10 rounded-full bg-cover bg-center border border-white shrink-0"
                      style={{ backgroundImage: `url(${stu.user.avatarUrl})` }}
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-xs font-semibold shrink-0">
                      {getInitials(stu.user.fullName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#102B50] truncate">
                      {stu.user.fullName}
                    </p>
                    <p className="text-[11px] text-[#4E607A] truncate">
                      {stu.studentCode} • {stu.user.phone}
                    </p>
                  </div>
                </div>
                <StatusBadge status={stu.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#4E607A] bg-[#F0F5FC]/70 rounded-xl p-2.5">
                <p className="truncate">
                  Course: <span className="font-semibold text-[#102B50]">{stu.course?.name ?? "None"}</span>
                </p>
                <p className="truncate">
                  Instr:{" "}
                  <span className="font-semibold text-[#102B50]">
                    {stu.assignedInstructor?.user.fullName ?? "Unassigned"}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {stu.status === "PENDING" && (
                  <>
                    <button
                      type="button"
                      onClick={() => approveStudent(stu.id)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget({ id: stu.id, name: stu.user.fullName });
                        setRejectReason("");
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-red-50 text-[#C84B47] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </>
                )}
                <Link
                  href={`/admin/students/${stu.id}`}
                  className="flex-1 min-h-[36px] inline-flex items-center justify-center veena-btn-primary text-xs font-semibold"
                >
                  Edit &amp; Manage Record
                </Link>
              </div>
            </div>
          ))}

          {/* Mobile Pagination */}
          <div className="flex items-center justify-between pt-2 text-xs text-[#4E607A]">
            <span>
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-2 veena-btn-secondary text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-3 py-2 veena-btn-secondary text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Sheet */}
      <MobileBottomSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter Students">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="REJECTED">Rejected</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Course</label>
            <select
              value={courseFilter}
              onChange={(e) => {
                setPage(1);
                setCourseFilter(e.target.value);
              }}
              className="w-full px-3 py-2.5 veena-input text-sm"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setAppliedSearch("");
                setStatusFilter("");
                setCourseFilter("");
                setPage(1);
                setFiltersOpen(false);
              }}
              className="flex-1 min-h-[40px] veena-btn-secondary text-xs font-semibold"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="flex-1 min-h-[40px] veena-btn-primary text-xs font-semibold"
            >
              Apply
            </button>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Register Student Sheet */}
      <MobileBottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New Student"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            required
            placeholder="Full Name"
            value={newStudent.fullName}
            onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newStudent.email}
            onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            placeholder="Phone"
            value={newStudent.phone}
            onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            placeholder="Student ID (Optional)"
            value={newStudent.studentCode}
            onChange={(e) =>
              setNewStudent({ ...newStudent, studentCode: e.target.value.toUpperCase() })
            }
            className="w-full px-3 py-2.5 veena-input text-sm uppercase"
          />
          <select
            value={newStudent.courseId}
            onChange={(e) => setNewStudent({ ...newStudent, courseId: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Course (Optional)</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={newStudent.assignedInstructorId}
            onChange={(e) =>
              setNewStudent({ ...newStudent, assignedInstructorId: e.target.value })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="">Instructor (Optional)</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.user.fullName} ({i.instructorCode})
              </option>
            ))}
          </select>
          <select
            value={newStudent.status}
            onChange={(e) =>
              setNewStudent({
                ...newStudent,
                status: e.target.value as "ACTIVE" | "APPROVED" | "PENDING",
              })
            }
            className="w-full px-3 py-2.5 veena-input text-sm"
          >
            <option value="ACTIVE">Active</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
          </select>
          <input
            placeholder="Address (Optional)"
            value={newStudent.address}
            onChange={(e) => setNewStudent({ ...newStudent, address: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
            <input
              type="checkbox"
              checked={newStudent.generateTempPassword}
              onChange={(e) =>
                setNewStudent({ ...newStudent, generateTempPassword: e.target.checked })
              }
              className="accent-[#1E5BB8]"
            />
            Generate temporary password automatically
          </label>
          {!newStudent.generateTempPassword && (
            <input
              type="text"
              required
              minLength={8}
              placeholder="Temporary password (min 8 chars)"
              value={newStudent.password}
              onChange={(e) => setNewStudent({ ...newStudent, password: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          )}
          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {creating ? "Creating..." : "Create Student Account"}
          </button>
        </form>
      </MobileBottomSheet>

      {/* Reject Sheet */}
      <MobileBottomSheet
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.name ?? ""}`}
      >
        <form onSubmit={submitReject} className="space-y-3">
          <textarea
            required
            minLength={3}
            rows={3}
            placeholder="Reason for rejection..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#C84B47] text-white text-xs font-semibold"
          >
            Confirm Rejection
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
