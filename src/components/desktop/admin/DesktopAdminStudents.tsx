"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Copy, KeyRound, LayoutGrid, Plus, Search, Table2, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import type { StudentProfileCardData } from "@/lib/portal/student-profile-card";

interface StudentRow {
  id: string;
  studentCode: string;
  status: string;
  registrationDate: string;
  approvedAt?: string | null;
  address?: string | null;
  twoWheelerTestDate?: string | null;
  fourWheelerTestDate?: string | null;
  learnerLicenceNumber?: string | null;
  drivingLicenceNumber?: string | null;
  user: {
    fullName: string;
    email: string;
    phone: string;
    avatarUrl?: string | null;
    isActive: boolean;
  };
  course?: {
    id: string;
    name: string;
    vehicleCategory?: string | null;
    hPracticeSessions?: number | null;
    roadPracticeSessions?: number | null;
  } | null;
  assignedInstructor?: { id: string; user: { fullName: string } } | null;
  profileCard?: StudentProfileCardData;
  paymentSummary?: {
    courseFee: number;
    amountPaid: number;
    discountAmount: number;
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

interface CourseOption {
  id: string;
  name: string;
}

interface InstructorOption {
  id: string;
  instructorCode: string;
  user: { fullName: string };
  isActive: boolean;
}

interface IssuedCredentials {
  fullName: string;
  userCode: string;
  email: string;
  temporaryPassword: string;
}

export function DesktopAdminStudents() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [instructors, setInstructors] = useState<InstructorOption[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedCreds, setIssuedCreds] = useState<IssuedCredentials | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("status") ?? "";
    }
    return "";
  });
  const [courseFilter, setCourseFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"registrationDate" | "studentName">("registrationDate");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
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

  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const fetchStudentsData = useCallback(async () => {
    const params = new URLSearchParams();
    if (appliedSearch) params.set("search", appliedSearch);
    if (statusFilter) params.set("status", statusFilter);
    if (courseFilter) params.set("courseId", courseFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    params.set("sortBy", sortBy);
    params.set("sortDir", sortDir);
    params.set("page", String(page));
    params.set("pageSize", "10");

    const res = await fetch(`/api/admin/students?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to fetch students.");
    return (await res.json()) as { students: StudentRow[]; pagination: PaginationMeta };
  }, [appliedSearch, statusFilter, courseFilter, dateFrom, dateTo, sortBy, sortDir, page]);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchStudentsData();
      setStudents(data.students);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading students");
    } finally {
      setLoading(false);
    }
  }, [fetchStudentsData]);

  const refreshStudents = useCallback(async () => {
    try {
      const data = await fetchStudentsData();
      setStudents(data.students);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Error refreshing students");
    }
  }, [fetchStudentsData]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/courses").then((r) => (r.ok ? r.json() : { courses: [] })),
      fetch("/api/admin/instructors").then((r) => (r.ok ? r.json() : { instructors: [] })),
    ])
      .then(([cJson, iJson]: [{ courses?: CourseOption[] }, { instructors?: InstructorOption[] }]) => {
        if (!active) return;
        if (Array.isArray(cJson.courses)) setCourses(cJson.courses);
        if (Array.isArray(iJson.instructors)) {
          setInstructors(iJson.instructors.filter((i) => i.isActive));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchStudentsData()
      .then((data) => {
        if (active) {
          setStudents(data.students);
          if (data.pagination) setPagination(data.pagination);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading students");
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
    setBusyStudentId(id);
    try {
      const res = await fetch(`/api/admin/students/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Failed to approve student.");
        return;
      }
      await refreshStudents();
    } finally {
      setBusyStudentId(null);
    }
  }

  async function submitReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionError(null);
    setRejecting(true);
    try {
      const res = await fetch(`/api/admin/students/${rejectTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REJECT", rejectedReason: rejectReason }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Failed to reject student.");
        return;
      }
      setRejectTarget(null);
      setRejectReason("");
      await refreshStudents();
    } finally {
      setRejecting(false);
    }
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
        setIssuedCreds({
          fullName: createdName,
          ...json.credentials,
        });
      }
      setShowCreate(false);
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
      refreshStudents();
    } finally {
      setCreating(false);
    }
  }

  function copyIssuedCredentials() {
    if (!issuedCreds) return;
    const text = `Veena Driving School Portal Credentials\nStudent: ${issuedCreds.fullName}\nUser ID: ${issuedCreds.userCode}\nEmail: ${issuedCreds.email}\nTemporary Password: ${issuedCreds.temporaryPassword}`;
    navigator.clipboard?.writeText(text).then(() => setCopiedCreds(true)).catch(() => {});
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Student Directory & Management</h1>
          <p className="text-sm text-[#4E607A]">
            Office-controlled student enrollment, unique Student IDs, approvals, and account management.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Register New Student
        </button>
      </div>

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37] flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {issuedCreds && (
        <div className="veena-panel p-5 border-[#1E5BB8]/30 bg-[#E6F0FD]/75 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">
                Student Account Created — Share Credentials Securely
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCreds(null)}
              className="text-xs text-[#4E607A] hover:text-[#102B50]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Student User ID</p>
              <p className="font-mono font-semibold text-[#102B50] mt-0.5">{issuedCreds.userCode}</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Email</p>
              <p className="font-semibold text-[#102B50] mt-0.5 truncate">{issuedCreds.email}</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Temporary Password (Shown Once)</p>
              <p className="font-mono font-semibold text-[#1E5BB8] mt-0.5">
                {issuedCreds.temporaryPassword}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={copyIssuedCredentials}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold"
            >
              <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
              {copiedCreds ? "Copied!" : "Copy Login Details"}
            </button>
            <span className="text-[11px] text-[#4E607A]">
              The student will be prompted to set a private password after signing in.
            </span>
          </div>
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="veena-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[#102B50]">
              Office Student Registration
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-[#4E607A] hover:text-[#102B50]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Full Name</label>
              <input
                required
                placeholder="Student Full Name"
                value={newStudent.fullName}
                onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
                className="w-full px-3 py-2 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Email</label>
              <input
                required
                type="email"
                placeholder="student@example.com"
                value={newStudent.email}
                onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
                className="w-full px-3 py-2 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone</label>
              <input
                required
                placeholder="Phone Number"
                value={newStudent.phone}
                onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })}
                className="w-full px-3 py-2 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Student ID (Optional — Auto-generated if blank)
              </label>
              <input
                placeholder="e.g. VDS-STU-101"
                value={newStudent.studentCode}
                onChange={(e) => setNewStudent({ ...newStudent, studentCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 veena-input uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Course</label>
              <select
                value={newStudent.courseId}
                onChange={(e) => setNewStudent({ ...newStudent, courseId: e.target.value })}
                className="w-full px-3 py-2 veena-input"
              >
                <option value="">Course (Optional)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Assigned Instructor
              </label>
              <select
                value={newStudent.assignedInstructorId}
                onChange={(e) =>
                  setNewStudent({ ...newStudent, assignedInstructorId: e.target.value })
                }
                className="w-full px-3 py-2 veena-input"
              >
                <option value="">Assign Later (Optional)</option>
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.user.fullName} ({i.instructorCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Account Status
              </label>
              <select
                value={newStudent.status}
                onChange={(e) =>
                  setNewStudent({
                    ...newStudent,
                    status: e.target.value as "ACTIVE" | "APPROVED" | "PENDING",
                  })
                }
                className="w-full px-3 py-2 veena-input"
              >
                <option value="ACTIVE">Active (Ready for Portal & Bookings)</option>
                <option value="APPROVED">Approved</option>
                <option value="PENDING">Pending Verification</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Address</label>
              <input
                placeholder="Address (Optional)"
                value={newStudent.address}
                onChange={(e) => setNewStudent({ ...newStudent, address: e.target.value })}
                className="w-full px-3 py-2 veena-input"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] cursor-pointer">
              <input
                type="checkbox"
                checked={newStudent.generateTempPassword}
                onChange={(e) =>
                  setNewStudent({ ...newStudent, generateTempPassword: e.target.checked })
                }
                className="accent-[#1E5BB8]"
              />
              Generate secure temporary password automatically
            </label>
            {!newStudent.generateTempPassword && (
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Temporary Password (min 8 chars, letters + numbers)
                </label>
                <input
                  type="text"
                  required={!newStudent.generateTempPassword}
                  minLength={8}
                  placeholder="Enter temporary password"
                  value={newStudent.password}
                  onChange={(e) => setNewStudent({ ...newStudent, password: e.target.value })}
                  className="w-full sm:max-w-xs px-3 py-2 veena-input text-sm"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {creating ? "Creating Student..." : "Create Student Account"}
          </button>
        </form>
      )}

      {rejectTarget && (
        <form onSubmit={submitReject} className="veena-card p-5 space-y-3 border-red-200/80">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#102B50]">
              Reject Registration: {rejectTarget.name}
            </h2>
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason("");
              }}
              className="text-xs text-[#4E607A] hover:text-[#102B50]"
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              required
              minLength={3}
              placeholder="Enter reason for rejection (e.g. incomplete documents)..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="flex-1 px-3.5 py-2 veena-input text-sm"
            />
            <button
              type="submit"
              disabled={rejecting}
              className="px-4 py-2 rounded-xl bg-[#C84B47] text-white text-xs font-semibold hover:bg-[#B83B37] disabled:opacity-60 transition"
            >
              {rejecting ? "Rejecting..." : "Confirm Rejection"}
            </button>
          </div>
        </form>
      )}

      {/* Search, Filters & Sorting */}
      <div className="veena-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search name, reg code, phone, LL/DL licence..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setPage(1);
                    setAppliedSearch(search);
                  }
                }}
                className="w-full pl-9 pr-3 py-2 veena-input text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setAppliedSearch(search);
              }}
              className="px-4 py-2 veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
            >
              Search
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 veena-input text-xs font-medium"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="REJECTED">Rejected</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <select
              value={courseFilter}
              onChange={(e) => {
                setPage(1);
                setCourseFilter(e.target.value);
              }}
              className="px-3 py-2 veena-input text-xs font-medium"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [sb, sd] = e.target.value.split(":") as ["registrationDate" | "studentName", "asc" | "desc"];
                setPage(1);
                setSortBy(sb);
                setSortDir(sd);
              }}
              className="px-3 py-2 veena-input text-xs font-medium"
            >
              <option value="registrationDate:desc">Newest Registered</option>
              <option value="registrationDate:asc">Oldest Registered</option>
              <option value="studentName:asc">Name (A → Z)</option>
              <option value="studentName:desc">Name (Z → A)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4E607A]">
          <span className="font-semibold">Registration Date:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
            className="px-2.5 py-1.5 veena-input text-xs"
            aria-label="Registration date from"
          />
          <span>to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(1);
              setDateTo(e.target.value);
            }}
            className="px-2.5 py-1.5 veena-input text-xs"
            aria-label="Registration date to"
          />
          {(appliedSearch || statusFilter || courseFilter || dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setAppliedSearch("");
                setStatusFilter("");
                setCourseFilter("");
                setDateFrom("");
                setDateTo("");
                setPage(1);
              }}
              className="text-xs font-semibold text-[#1E5BB8] hover:underline"
            >
              Clear Filters
            </button>
          )}

          <div className="ml-auto inline-flex items-center rounded-xl bg-[#F0F5FC] border border-[#D6E6FB] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                viewMode === "cards"
                  ? "bg-white text-[#102B50] shadow-xs"
                  : "text-[#4E607A] hover:text-[#102B50]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                viewMode === "table"
                  ? "bg-white text-[#102B50] shadow-xs"
                  : "text-[#4E607A] hover:text-[#102B50]"
              }`}
            >
              <Table2 className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Table
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <MiniProfileCardSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadStudents} />
      ) : students.length === 0 ? (
        <EmptyState
          title="No Students Found"
          description="No student records match the current search and filter criteria."
        />
      ) : viewMode === "cards" ? (
        <div className="space-y-5" data-testid="admin-students-card-list">
          <div className="space-y-5 max-w-[820px]">
            {students.map((stu) => (
              <StudentMiniProfileCard
                key={stu.id}
                student={stu}
                profileHref={`/admin/students/${stu.id}`}
                testId={`admin-student-card-${stu.id}`}
                footerSlot={
                  stu.status === "PENDING" ? (
                    <div className="veena-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#4E607A]">
                        Pending office review • {stu.studentCode}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyStudentId === stu.id}
                          onClick={() => approveStudent(stu.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white disabled:opacity-60 transition"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {busyStudentId === stu.id ? "Approving..." : "Approve"}
                        </button>
                        <button
                          type="button"
                          disabled={busyStudentId === stu.id}
                          onClick={() => {
                            setRejectTarget({ id: stu.id, name: stu.user.fullName });
                            setRejectReason("");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-50/90 text-[#C84B47] text-xs font-semibold hover:bg-red-100 disabled:opacity-60 transition"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : undefined
                }
              />
            ))}
          </div>

          <div className="veena-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4E607A] max-w-[820px]">
            <span>
              Showing {students.length} of {pagination.total} students (Page {pagination.page} of{" "}
              {pagination.totalPages})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="veena-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-xs text-[#4E607A]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Course</th>
                  <th className="py-3 px-4 font-semibold">Instructor</th>
                  <th className="py-3 px-4 font-semibold">Payment</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#102B50]/[0.06]">
                {students.map((stu) => {
                  const initials = stu.user.fullName
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <tr key={stu.id} className="hover:bg-white/50 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {stu.user.avatarUrl ? (
                            <div
                              className="h-9 w-9 rounded-full bg-cover bg-center border border-white shadow-xs shrink-0"
                              style={{ backgroundImage: `url(${stu.user.avatarUrl})` }}
                              aria-label={stu.user.fullName}
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-full bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-xs font-semibold shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/admin/students/${stu.id}`}
                              className="font-semibold text-[#102B50] hover:text-[#1E5BB8] transition block truncate"
                            >
                              {stu.user.fullName}
                            </Link>
                            <p className="text-xs text-[#4E607A] truncate">
                              {stu.studentCode} • {stu.user.phone}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#102B50]">
                        <p className="font-medium">{stu.course?.name ?? "Unassigned"}</p>
                        <p className="text-[11px] text-[#4E607A]">
                          Reg: {new Date(stu.registrationDate).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {stu.assignedInstructor ? (
                          <span className="font-medium text-[#102B50]">
                            {stu.assignedInstructor.user.fullName}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-[#9B6B16] text-[11px] font-semibold border border-amber-200/70">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {stu.paymentSummary ? (
                          <div className="space-y-0.5">
                            <StatusBadge status={stu.paymentSummary.paymentStatus} />
                            {stu.paymentSummary.outstandingBalance > 0 && (
                              <p className="text-[11px] text-[#4E607A]">
                                Due: INR {stu.paymentSummary.outstandingBalance.toLocaleString("en-IN")}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#7C8CA3]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          <StatusBadge status={stu.status} />
                          {!stu.user.isActive && <StatusBadge status="INACTIVE" />}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        {stu.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={busyStudentId === stu.id}
                              onClick={() => approveStudent(stu.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white disabled:opacity-60 transition"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {busyStudentId === stu.id ? "Approving..." : "Approve"}
                            </button>
                            <button
                              type="button"
                              disabled={busyStudentId === stu.id}
                              onClick={() => {
                                setRejectTarget({ id: stu.id, name: stu.user.fullName });
                                setRejectReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-50/90 text-[#C84B47] text-xs font-semibold hover:bg-red-100 disabled:opacity-60 transition"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        <Link
                          href={`/admin/students/${stu.id}`}
                          className="inline-block px-3 py-1 rounded-xl veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
                        >
                          Open Record
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#102B50]/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4E607A]">
            <span>
              Showing {students.length} of {pagination.total} students (Page {pagination.page} of{" "}
              {pagination.totalPages})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
