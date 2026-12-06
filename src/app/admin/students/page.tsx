"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface StudentRow {
  id: string;
  studentCode: string;
  status: string;
  registrationDate: string;
  learnerLicenceNumber?: string | null;
  drivingLicenceNumber?: string | null;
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

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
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

  const [showCreate, setShowCreate] = useState(false);
  const [newStudent, setNewStudent] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
    courseId: "",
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

  useEffect(() => {
    let active = true;
    fetch("/api/admin/courses")
      .then((r) => (r.ok ? r.json() : { courses: [] }))
      .then((json: { courses?: CourseOption[] }) => {
        if (active && Array.isArray(json.courses)) {
          setCourses(json.courses);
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
    loadStudents();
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
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Failed to reject student.");
      return;
    }
    setRejectTarget(null);
    setRejectReason("");
    loadStudents();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    const res = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newStudent,
        courseId: newStudent.courseId || undefined,
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setNewStudent({ fullName: "", email: "", phone: "", address: "", courseId: "" });
      loadStudents();
    } else {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Failed to create student.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Student Directory & Management</h1>
          <p className="text-sm text-[#4E607A]">
            Search, filter, approve registrations, and manage student assignments and records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Add Student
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

      {showCreate && (
        <form onSubmit={handleCreate} className="veena-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            required
            placeholder="Full Name"
            value={newStudent.fullName}
            onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={newStudent.email}
            onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <input
            required
            placeholder="Phone"
            value={newStudent.phone}
            onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <input
            placeholder="Address"
            value={newStudent.address}
            onChange={(e) => setNewStudent({ ...newStudent, address: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          />
          <select
            value={newStudent.courseId}
            onChange={(e) => setNewStudent({ ...newStudent, courseId: e.target.value })}
            className="px-3 py-2 veena-input text-sm"
          >
            <option value="">Course (Optional)</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-4 py-2 veena-btn-primary text-xs font-semibold"
          >
            Save Student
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
              className="px-4 py-2 rounded-xl bg-[#C84B47] text-white text-xs font-semibold hover:bg-[#B83B37] transition"
            >
              Confirm Rejection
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
              className="text-xs font-semibold text-[#1E5BB8] hover:underline ml-auto"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading Student Directory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadStudents} />
      ) : students.length === 0 ? (
        <EmptyState
          title="No Students Found"
          description="No student records match the current search and filter criteria."
        />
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
                        <StatusBadge status={stu.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        {stu.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              onClick={() => approveStudent(stu.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white transition"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-50/90 text-[#C84B47] text-xs font-semibold hover:bg-red-100 transition"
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

          {/* Pagination Footer */}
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
