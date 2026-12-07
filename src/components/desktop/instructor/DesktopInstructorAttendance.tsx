"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { AttendanceCardSkeleton } from "@/components/attendance/AttendanceCardSkeleton";
import { AttendanceStudentDirectory } from "@/components/attendance/AttendanceStudentDirectory";
import { DigitalAttendanceCard } from "@/components/attendance/DigitalAttendanceCard";
import {
  fetchAttendanceDirectory,
  fetchStudentAttendanceCard,
  type AttendanceCardDirectoryItem,
  type AttendanceCardPayload,
} from "@/lib/portal/attendance";

export function DesktopInstructorAttendance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedStudentId = searchParams.get("studentId");

  const [students, setStudents] = useState<AttendanceCardDirectoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  const [activeCard, setActiveCard] = useState<AttendanceCardPayload | null>(
    null
  );
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardRetryKey, setCardRetryKey] = useState(0);

  const loadDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const res = await fetchAttendanceDirectory();
      setStudents(res.students);
    } catch (err) {
      setDirectoryError(
        err instanceof Error ? err.message : "Unable to load students."
      );
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAttendanceDirectory()
      .then((res) => {
        if (active) {
          setStudents(res.students);
          setDirectoryError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setDirectoryError(
            err instanceof Error ? err.message : "Unable to load students."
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

  function openStudentCard(studentId: string) {
    setCardError(null);
    router.replace(
      `/instructor/attendance?studentId=${encodeURIComponent(studentId)}`,
      { scroll: false }
    );
  }

  function closeStudentCard() {
    setActiveCard(null);
    setCardError(null);
    router.replace("/instructor/attendance", { scroll: false });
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
  }

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.user.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        (s.user.phone ?? "").toLowerCase().includes(q)
    );
  }, [students, search]);

  if (selectedStudentId) {
    const isCardLoading =
      !cardError && (!activeCard || activeCard.student.id !== selectedStudentId);

    return (
      <div
        className="space-y-5 max-w-[920px]"
        data-testid="instructor-attendance-card-view"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeStudentCard}
            data-testid="back-to-attendance-directory"
            className="inline-flex items-center gap-2 px-3.5 py-2 veena-btn-secondary text-xs font-semibold text-[#102B50]"
          >
            <ArrowLeft className="h-4 w-4 text-[#1E5BB8]" />
            Back to Assigned Students
          </button>

          {activeCard && activeCard.student.id === selectedStudentId && (
            <span className="text-xs font-medium text-[#4E607A]">
              Showing Digital Attendance Card • {activeCard.student.studentCode}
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
    <div className="space-y-6" data-testid="desktop-instructor-attendance">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">
            Digital Student Attendance Cards
          </h1>
          <p className="text-sm text-[#4E607A]">
            Select an assigned student to open their digital attendance card and mark classes sequentially.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
          <input
            type="search"
            placeholder="Search by student name or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="instructor-attendance-search"
            className="w-full pl-9 pr-3 py-2 veena-input text-sm"
          />
        </div>
      </div>

      {loadingDirectory ? (
        <MiniProfileCardSkeleton count={3} />
      ) : directoryError ? (
        <ErrorState message={directoryError} onRetry={loadDirectory} />
      ) : filteredStudents.length === 0 ? (
        <EmptyState
          title={search ? "No Matching Students" : "No Assigned Students"}
          description={
            search
              ? "Try a different student name or Student ID."
              : "Students assigned to you by the Admin will appear here."
          }
        />
      ) : (
        <AttendanceStudentDirectory
          students={filteredStudents}
          onSelectStudent={openStudentCard}
        />
      )}
    </div>
  );
}
