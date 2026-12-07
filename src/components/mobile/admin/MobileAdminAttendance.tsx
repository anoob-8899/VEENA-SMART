"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, History, Search } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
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
  classNumber: number | null;
  vehicleCategory: string | null;
  date: string;
  status: AttendanceStatusValue;
  correctionNote?: string | null;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string };
  };
  instructor: { user: { fullName: string } };
}

export function MobileAdminAttendance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedStudentId = searchParams.get("studentId");

  const [tab, setTab] = useState<"cards" | "register">("cards");
  const [students, setStudents] = useState<AttendanceCardDirectoryItem[]>([]);
  const [instructors, setInstructors] = useState<
    Array<{ id: string; instructorCode: string; fullName: string }>
  >([]);
  const [search, setSearch] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("");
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

  function handleTabChange(next: "cards" | "register") {
    setTab(next);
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
  }, [students, search, instructorFilter, completionFilter]);

  if (selectedStudentId) {
    const isCardLoading =
      !cardError && (!activeCard || activeCard.student.id !== selectedStudentId);

    return (
      <div className="space-y-4" data-testid="mobile-admin-attendance-card">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeStudentCard}
            data-testid="mobile-admin-back-to-directory"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 veena-btn-secondary text-xs font-semibold text-[#102B50]"
          >
            <ArrowLeft className="h-4 w-4 text-[#1E5BB8]" />
            All Student Cards
          </button>
          {activeCard && activeCard.student.id === selectedStudentId && (
            <span className="text-[11px] font-semibold text-[#4E607A]">
              {activeCard.student.studentCode}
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
    <div className="space-y-4" data-testid="mobile-admin-attendance">
      <MobilePageHeader
        title="Attendance Cards"
        subtitle="Inspect cards, correct entries, and manage extra class allocations."
        action={
          <a
            href="/api/admin/reports/export?type=attendance"
            className="w-full min-h-[40px] px-3.5 veena-btn-secondary inline-flex items-center justify-center gap-1.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Export Attendance CSV
          </a>
        }
      />

      <MobilePillTabs
        value={tab}
        onChange={handleTabChange}
        items={[
          { key: "cards", label: "Student Cards", count: students.length },
          {
            key: "register",
            label: "Register",
            count: records.length || undefined,
          },
        ]}
      />

      {tab === "cards" ? (
        <div className="space-y-3">
          <div className="veena-card p-3 space-y-2.5">
            <div className="relative">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search student name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="mobile-admin-attendance-search"
                className="w-full pl-9 pr-3 py-2 veena-input text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={instructorFilter}
                onChange={(e) => setInstructorFilter(e.target.value)}
                className="px-2.5 py-2 veena-input text-[11px] font-semibold"
              >
                <option value="">All Instructors</option>
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.fullName}
                  </option>
                ))}
              </select>
              <select
                value={completionFilter}
                onChange={(e) => setCompletionFilter(e.target.value)}
                className="px-2.5 py-2 veena-input text-[11px] font-semibold"
              >
                <option value="ALL">All Progress</option>
                <option value="ZERO">0 Classes</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>

          {loadingDirectory ? (
            <MiniProfileCardSkeleton count={3} />
          ) : directoryError ? (
            <ErrorState message={directoryError} onRetry={loadDirectory} />
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              title="No Matching Students"
              description="Adjust your search or filters."
            />
          ) : (
            <AttendanceStudentDirectory
              students={filteredStudents}
              onSelectStudent={openStudentCard}
              showInstructorBadge
            />
          )}
        </div>
      ) : loadingRegister ? (
        <LoadingState label="Loading register..." />
      ) : registerError ? (
        <ErrorState message={registerError} onRetry={loadRegister} />
      ) : records.length === 0 ? (
        <EmptyState
          title="No Attendance Records"
          description="Records appear here once marked."
        />
      ) : (
        <div className="space-y-2.5">
          {records.map((r) => (
            <div key={r.id} className="veena-card p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#102B50]">
                    {r.student.user.fullName}{" "}
                    <span className="text-[#1E5BB8]">
                      {r.classNumber !== null
                        ? `• #${String(r.classNumber).padStart(2, "0")}`
                        : ""}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#4E607A]">
                    {formatIstShortDate(getIstDateKey(r.date))} •{" "}
                    {formatAttendanceVehicleLabel(r.vehicleCategory)} •{" "}
                    {r.instructor.user.fullName}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>

              {r.correctionNote && (
                <p className="text-[11px] text-[#4E607A] bg-[#F0F5FC] rounded-xl px-2.5 py-1 inline-flex items-center gap-1">
                  <History className="h-3 w-3 text-[#1E5BB8] shrink-0" />
                  {r.correctionNote}
                </p>
              )}

              <button
                type="button"
                onClick={() => openStudentCard(r.student.id)}
                className="w-full min-h-[36px] veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
              >
                Open Student Card
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
