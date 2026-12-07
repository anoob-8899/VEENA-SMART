"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  CreditCard,
  Download,
  History,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { AttendanceCardSkeleton } from "@/components/attendance/AttendanceCardSkeleton";
import { AttendanceStudentDirectory } from "@/components/attendance/AttendanceStudentDirectory";
import { DigitalAttendanceCard } from "@/components/attendance/DigitalAttendanceCard";
import {
  fetchAttendanceDirectory,
  fetchStudentAttendanceCard,
  formatAttendanceVehicleLabel,
  type AttendanceCardDirectoryItem,
  type AttendanceCardPayload,
  type AttendanceStatusValue,
} from "@/lib/portal/attendance";
import { formatIstShortDate, getIstDateKey } from "@/lib/timezone";

interface FlatAttendanceRow {
  id: string;
  studentId: string;
  classNumber: number | null;
  vehicleCategory: string | null;
  date: string;
  status: AttendanceStatusValue;
  acknowledgement?: string | null;
  correctionNote?: string | null;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string };
  };
  instructor: { user: { fullName: string } };
  booking?: { bookingCode: string; sessionType: string } | null;
  markedBy: { fullName: string };
  correctionHistory?: Array<{ id: string }>;
}

export function DesktopAdminAttendance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedStudentId = searchParams.get("studentId");

  const [activeTab, setActiveTab] = useState<"cards" | "register">("cards");

  const [students, setStudents] = useState<AttendanceCardDirectoryItem[]>([]);
  const [instructors, setInstructors] = useState<
    Array<{ id: string; instructorCode: string; fullName: string }>
  >([]);
  const [search, setSearch] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [completionFilter, setCompletionFilter] = useState("ALL");
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  const [activeCard, setActiveCard] = useState<AttendanceCardPayload | null>(
    null
  );
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardRetryKey, setCardRetryKey] = useState(0);

  const [records, setRecords] = useState<FlatAttendanceRow[]>([]);
  const [loadingRegister, setLoadingRegister] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerSearch, setRegisterSearch] = useState("");

  const loadDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const res = await fetchAttendanceDirectory();
      setStudents(res.students);
      if (res.instructors) setInstructors(res.instructors);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : "Failed to load student cards."
      );
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  const loadRegister = useCallback(async () => {
    setLoadingRegister(true);
    setRegisterError(null);
    try {
      const res = await fetch("/api/attendance", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load attendance register.");
      const json = (await res.json()) as { records: FlatAttendanceRow[] };
      setRecords(json.records ?? []);
    } catch (err) {
      setRegisterError(
        err instanceof Error ? err.message : "Failed to load register."
      );
    } finally {
      setLoadingRegister(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAttendanceDirectory()
      .then((res) => {
        if (!active) return;
        setStudents(res.students);
        if (res.instructors) setInstructors(res.instructors);
        setDirectoryError(null);
      })
      .catch((err) => {
        if (active) {
          setDirectoryError(
            err instanceof Error ? err.message : "Failed to load student cards."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingDirectory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedStudentId) return;
    let active = true;
    fetchStudentAttendanceCard(selectedStudentId)
      .then((card) => {
        if (active) {
          setActiveCard(card);
          setCardError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setCardError(
            err instanceof Error ? err.message : "Unable to load attendance card."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [selectedStudentId, cardRetryKey]);

  function handleTabSwitch(next: "cards" | "register") {
    setActiveTab(next);
    if (next === "register" && records.length === 0) {
      loadRegister();
    }
  }

  function openStudentCard(studentId: string) {
    setCardError(null);
    router.replace(
      `/admin/attendance?studentId=${encodeURIComponent(studentId)}`,
      { scroll: false }
    );
  }

  function closeStudentCard() {
    setActiveCard(null);
    setCardError(null);
    router.replace("/admin/attendance", { scroll: false });
  }

  function handleCardUpdated(nextCard: AttendanceCardPayload) {
    setActiveCard(nextCard);
    setStudents((prev) =>
      prev.map((item) =>
        item.id === nextCard.student.id
          ? {
              ...item,
              profileCard: nextCard.student.profileCard,
              categoryBreakdown: nextCard.summary.categoryBreakdown,
              attendanceCompletedAt: nextCard.summary.attendanceCompletedAt,
              additionalClasses: nextCard.summary.additionalClasses,
            }
          : item
      )
    );
    if (records.length > 0) {
      loadRegister();
    }
  }

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (
        q &&
        !s.user.fullName.toLowerCase().includes(q) &&
        !s.studentCode.toLowerCase().includes(q) &&
        !(s.user.phone ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (instructorFilter && s.assignedInstructor?.id !== instructorFilter) {
        return false;
      }
      if (categoryFilter && s.course?.vehicleCategory !== categoryFilter) {
        return false;
      }
      if (completionFilter === "ZERO" && s.profileCard.completedClasses !== 0) {
        return false;
      }
      if (
        completionFilter === "IN_PROGRESS" &&
        !(
          s.profileCard.completedClasses > 0 &&
          s.profileCard.remainingClasses > 0
        )
      ) {
        return false;
      }
      if (
        completionFilter === "COMPLETED" &&
        !(
          s.profileCard.totalAllocatedClasses > 0 &&
          s.profileCard.remainingClasses === 0
        )
      ) {
        return false;
      }
      return true;
    });
  }, [students, search, instructorFilter, categoryFilter, completionFilter]);

  const filteredRecords = useMemo(() => {
    const q = registerSearch.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.student.user.fullName.toLowerCase().includes(q) ||
        r.student.studentCode.toLowerCase().includes(q) ||
        r.instructor.user.fullName.toLowerCase().includes(q)
    );
  }, [records, registerSearch]);

  if (selectedStudentId) {
    const isCardLoading =
      !cardError && (!activeCard || activeCard.student.id !== selectedStudentId);

    return (
      <div
        className="space-y-5 max-w-[920px]"
        data-testid="admin-attendance-card-view"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeStudentCard}
            data-testid="admin-back-to-attendance-directory"
            className="inline-flex items-center gap-2 px-3.5 py-2 veena-btn-secondary text-xs font-semibold text-[#102B50]"
          >
            <ArrowLeft className="h-4 w-4 text-[#1E5BB8]" />
            Back to All Student Attendance Cards
          </button>

          {activeCard && activeCard.student.id === selectedStudentId && (
            <span className="text-xs font-medium text-[#4E607A]">
              Admin Mode • Click any completed box to inspect or correct
            </span>
          )}
        </div>

        {isCardLoading ? (
          <AttendanceCardSkeleton />
        ) : cardError || !activeCard ? (
          <ErrorState
            message={cardError ?? "Unable to load student attendance card."}
            onRetry={() => {
              setCardError(null);
              setCardRetryKey((k) => k + 1);
            }}
          />
        ) : (
          <DigitalAttendanceCard
            card={activeCard}
            onCardUpdated={handleCardUpdated}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="desktop-admin-attendance">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">
            Attendance Cards &amp; Register
          </h1>
          <p className="text-sm text-[#4E607A]">
            Inspect student attendance cards, authorize extra classes, and audit-log attendance corrections.
          </p>
        </div>

        <a
          href="/api/admin/reports/export?type=attendance"
          className="inline-flex items-center gap-2 px-4 py-2 veena-btn-secondary text-xs font-semibold self-start sm:self-auto"
        >
          <Download className="h-4 w-4 text-[#1E5BB8]" />
          Export Attendance CSV
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleTabSwitch("cards")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition ${
            activeTab === "cards"
              ? "bg-[#1E5BB8] text-white shadow-xs"
              : "veena-btn-secondary text-[#4E607A]"
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          Student Attendance Cards ({students.length})
        </button>
        <button
          type="button"
          onClick={() => handleTabSwitch("register")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition ${
            activeTab === "register"
              ? "bg-[#1E5BB8] text-white shadow-xs"
              : "veena-btn-secondary text-[#4E607A]"
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          Attendance Register &amp; Corrections
        </button>
      </div>

      {activeTab === "cards" ? (
        <div className="space-y-5">
          <div className="veena-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search student name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="admin-attendance-search"
                className="w-full pl-9 pr-3 py-2 veena-input text-xs font-medium"
              />
            </div>

            <select
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs font-semibold"
              aria-label="Filter by instructor"
            >
              <option value="">All Instructors</option>
              {instructors.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.fullName}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs font-semibold"
              aria-label="Filter by course category"
            >
              <option value="">All Course Categories</option>
              <option value="LMV">Four Wheeler (LMV)</option>
              <option value="TWO_WHEELER">Two Wheeler</option>
              <option value="LMV_MCWG">Combined (2W + 4W)</option>
              <option value="HEAVY">Heavy Vehicle</option>
            </select>

            <select
              value={completionFilter}
              onChange={(e) => setCompletionFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs font-semibold"
              aria-label="Filter by completion status"
            >
              <option value="ALL">All Progress States</option>
              <option value="ZERO">Zero Completed Classes</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Course Completed</option>
            </select>
          </div>

          {loadingDirectory ? (
            <MiniProfileCardSkeleton count={3} />
          ) : directoryError ? (
            <ErrorState message={directoryError} onRetry={loadDirectory} />
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              title="No Matching Student Cards"
              description="Adjust your search or filter criteria."
            />
          ) : (
            <AttendanceStudentDirectory
              students={filteredStudents}
              onSelectStudent={openStudentCard}
              showInstructorBadge
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Filter register by student or instructor..."
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 veena-input text-xs"
              />
            </div>
            <button
              type="button"
              onClick={loadRegister}
              className="px-3.5 py-2 veena-btn-secondary text-xs font-semibold self-start sm:self-auto"
            >
              Refresh Register
            </button>
          </div>

          {loadingRegister ? (
            <LoadingState label="Loading attendance register..." />
          ) : registerError ? (
            <ErrorState message={registerError} onRetry={loadRegister} />
          ) : filteredRecords.length === 0 ? (
            <EmptyState
              title="No Attendance Records"
              description="Attendance marked by instructors will appear here."
            />
          ) : (
            <div className="veena-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date (IST)</th>
                      <th className="py-3 px-4 font-semibold">Class #</th>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Instructor</th>
                      <th className="py-3 px-4 font-semibold">Category</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">
                        Audit / Correction
                      </th>
                      <th className="py-3 px-4 font-semibold text-right">
                        Card
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#102B50]/[0.06]">
                    {filteredRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-white/50 transition">
                        <td className="py-3 px-4 font-semibold text-[#102B50] whitespace-nowrap">
                          {formatIstShortDate(getIstDateKey(r.date))}
                        </td>
                        <td className="py-3 px-4 font-bold text-[#1E5BB8] tabular-nums">
                          {r.classNumber !== null
                            ? `#${String(r.classNumber).padStart(2, "0")}`
                            : "—"}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#102B50]">
                            {r.student.user.fullName}
                          </p>
                          <p className="text-[11px] text-[#4E607A]">
                            {r.student.studentCode}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">
                          {r.instructor.user.fullName}
                        </td>
                        <td className="py-3 px-4 text-[#4E607A]">
                          {formatAttendanceVehicleLabel(r.vehicleCategory)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-3 px-4 text-[#4E607A] max-w-[240px]">
                          {r.correctionNote ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#102B50]">
                              <History className="h-3 w-3 text-[#1E5BB8] shrink-0" />
                              <span className="truncate">
                                {r.correctionNote}
                              </span>
                            </span>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openStudentCard(r.student.id)}
                            className="px-3 py-1.5 rounded-xl veena-btn-secondary text-[11px] font-semibold text-[#1E5BB8]"
                          >
                            Open Card
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
