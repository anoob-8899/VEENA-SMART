"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  Award,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Plus,
  ShieldAlert,
  Truck,
  UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  CarOutlineIcon,
  MotorcycleOutlineIcon,
} from "@/components/profile/ProfileCardDecorations";
import { AttendanceMarkDialog } from "@/components/attendance/AttendanceMarkDialog";
import { AttendanceDetailModal } from "@/components/attendance/AttendanceDetailModal";
import { AttendanceAllocationModal } from "@/components/attendance/AttendanceAllocationModal";
import { getInitials } from "@/lib/portal/format";
import {
  buildOfficialDrivingTestEntries,
  deriveVehicleCategories,
  formatDrivingTestDate,
  formatStatCount,
  getOptimizedAvatarUrl,
  type StudentVehiclePillCategory,
} from "@/lib/portal/student-profile-card";
import {
  formatAttendanceVehicleLabel,
  type AttendanceCardPayload,
  type AttendanceCardRecord,
} from "@/lib/portal/attendance";
import { formatIstShortDate } from "@/lib/timezone";

interface DigitalAttendanceCardProps {
  card: AttendanceCardPayload;
  onCardUpdated?: (nextCard: AttendanceCardPayload) => void;
  readOnly?: boolean;
}

function CourseVehiclePill({
  category,
}: {
  category: StudentVehiclePillCategory;
}) {
  const label =
    category === "TWO_WHEELER"
      ? "Two Wheeler"
      : category === "FOUR_WHEELER"
        ? "Four Wheeler"
        : "Heavy Vehicle";

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#CFE1FB] shadow-[0_2px_8px_-4px_rgba(16,43,80,0.12)] px-3 py-1 text-xs font-semibold text-[#102B50]">
      {category === "TWO_WHEELER" ? (
        <MotorcycleOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
      ) : category === "FOUR_WHEELER" ? (
        <CarOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
      ) : (
        <Truck className="h-3.5 w-3.5 text-[#1E5BB8]" />
      )}
      <span>{label}</span>
    </span>
  );
}

export function DigitalAttendanceCard({
  card,
  onCardUpdated,
  readOnly = false,
}: DigitalAttendanceCardProps) {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [markModalClass, setMarkModalClass] = useState<number | null>(null);
  const [detailRecord, setDetailRecord] = useState<AttendanceCardRecord | null>(
    null
  );
  const [allocationOpen, setAllocationOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { student, summary, records, nonCreditRecords, permissions } = card;
  const effectiveCanMark = !readOnly && permissions.canMark;
  const effectiveCanManageAllocation =
    !readOnly && permissions.canManageAllocation;

  const optimizedPhoto = getOptimizedAvatarUrl(student.avatarUrl);
  const showPhoto = Boolean(optimizedPhoto && failedPhotoUrl !== optimizedPhoto);
  const initials = getInitials(student.fullName);

  const vehicleCategories = useMemo(
    () => deriveVehicleCategories(student.course?.vehicleCategory),
    [student.course?.vehicleCategory]
  );

  const drivingTestEntries = useMemo(
    () =>
      buildOfficialDrivingTestEntries({
        twoWheelerTestDate: student.twoWheelerTestDate,
        fourWheelerTestDate: student.fourWheelerTestDate,
      }),
    [student.twoWheelerTestDate, student.fourWheelerTestDate]
  );

  const recordByClassNumber = useMemo(() => {
    const map = new Map<number, AttendanceCardRecord>();
    for (const r of records) {
      if (r.classNumber !== null) {
        map.set(r.classNumber, r);
      }
    }
    return map;
  }, [records]);

  const boxes = useMemo(() => {
    const list: number[] = [];
    for (let i = 1; i <= summary.totalAllocatedClasses; i++) {
      list.push(i);
    }
    return list;
  }, [summary.totalAllocatedClasses]);

  const effectiveCard = useMemo<AttendanceCardPayload>(
    () =>
      readOnly
        ? {
            ...card,
            permissions: {
              canMark: false,
              canCorrect: false,
              canManageAllocation: false,
            },
          }
        : card,
    [card, readOnly]
  );

  function handleMarked(
    nextCard: AttendanceCardPayload,
    markedClassNumber: number
  ) {
    setToastMessage(
      `Class #${String(markedClassNumber).padStart(
        2,
        "0"
      )} attendance confirmed and saved.`
    );
    onCardUpdated?.(nextCard);
  }

  function handleCorrected(nextCard: AttendanceCardPayload) {
    setToastMessage("Attendance record updated with audit trail.");
    onCardUpdated?.(nextCard);
  }

  function handleAllocated(nextCard: AttendanceCardPayload) {
    setToastMessage(
      `Allocated classes updated to ${nextCard.summary.totalAllocatedClasses}.`
    );
    onCardUpdated?.(nextCard);
  }

  return (
    <div
      className="space-y-4"
      data-testid="digital-attendance-card"
      data-student-id={student.id}
    >
      {toastMessage && (
        <div
          className="rounded-2xl bg-[#EAF9F1] border border-[#9EE0BC] px-4 py-3 text-xs font-semibold text-[#157A3B] flex items-center justify-between gap-3"
          role="status"
          data-testid="attendance-success-banner"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-[11px] underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Traditional Card Shell */}
      <article className="rounded-[24px] bg-white border border-[#CFE1FB] shadow-[0_18px_42px_-14px_rgba(16,43,80,0.12),0_4px_14px_-4px_rgba(30,91,184,0.08)] overflow-hidden">
        {/* FRONT SIDE: Student Profile Header */}
        <header className="relative overflow-hidden bg-gradient-to-br from-[#F7FAFF] via-[#FFFFFF] to-[#EDF4FE] border-b border-[#D6E6FB] px-4 py-5 sm:px-6 sm:py-6">
          {/* Subtle decorative Veena blue top-right curve */}
          <svg
            viewBox="0 0 360 160"
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 right-0 h-32 w-56 opacity-45"
            aria-hidden="true"
          >
            <path
              d="M 110 0 L 360 0 L 360 135 C 275 118 220 74 165 36 C 142 20 124 8 110 0 Z"
              fill="#DCEBFF"
            />
            <path
              d="M 190 0 L 360 0 L 360 88 C 295 82 248 48 190 0 Z"
              fill="#BBD7FA"
              opacity="0.7"
            />
          </svg>

          <div className="relative z-10 space-y-4">
            {/* Brand Header Row: Original Veena Logo + Card ID & Status */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5">
                <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-white border border-[#D6E6FB] p-1 shadow-xs flex items-center justify-center shrink-0">
                  <Image
                    src="/images/veena-logo.png"
                    alt="Veena Driving School Logo"
                    width={44}
                    height={44}
                    className="h-full w-full object-contain"
                    priority
                  />
                </div>
                <div className="leading-tight">
                  <p className="text-xs sm:text-sm font-bold text-[#102B50]">
                    Veena Driving School
                  </p>
                  <p className="text-[10.5px] sm:text-[11px] font-medium text-[#4E607A]">
                    Student Attendance Card • Changanassery
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="px-2.5 py-1 rounded-full bg-[#E6F0FD] border border-[#CFE1FB] text-[11px] font-bold text-[#102B50] tracking-wide"
                  data-testid="attendance-card-student-code"
                >
                  {student.studentCode}
                </span>
                <StatusBadge status={student.status} />
              </div>
            </div>

            {/* Profile Identity Body */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 pt-1">
              {/* Student Photograph */}
              <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full p-[3px] bg-gradient-to-br from-[#2B7AE4] via-[#1E5BB8] to-[#124291] shadow-[0_12px_26px_-8px_rgba(16,43,80,0.24)] shrink-0">
                <div className="h-full w-full rounded-full p-[2.5px] bg-white">
                  <div className="h-full w-full rounded-full overflow-hidden bg-gradient-to-br from-[#E6F0FD] to-[#BED8FA] flex items-center justify-center">
                    {showPhoto && optimizedPhoto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={optimizedPhoto}
                        alt={student.fullName}
                        onError={() => setFailedPhotoUrl(optimizedPhoto)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-bold text-[#102B50] select-none">
                        {initials}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Details Column */}
              <div className="flex-1 min-w-0 text-center sm:text-left space-y-2.5">
                <div>
                  <h2
                    className="text-xl sm:text-2xl font-bold tracking-tight text-[#102B50] break-words"
                    data-testid="attendance-card-student-name"
                  >
                    {student.fullName}
                  </h2>
                  <p className="text-xs font-medium text-[#4E607A] mt-0.5">
                    {student.course?.name ?? "Course assignment pending"}
                  </p>
                </div>

                {/* Location & Instructor */}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs text-[#4E607A]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
                    <span className="truncate max-w-[260px]">
                      {student.address?.trim() || "Location not provided"}
                    </span>
                  </span>
                  {student.assignedInstructor && (
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
                      <span>
                        Instructor:{" "}
                        <strong className="font-semibold text-[#102B50]">
                          {student.assignedInstructor.fullName}
                        </strong>
                      </span>
                    </span>
                  )}
                </div>

                {/* Vehicle Category Pills + Driving Test Date */}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                  {vehicleCategories.length > 0 ? (
                    vehicleCategories.map((cat) => (
                      <CourseVehiclePill key={cat} category={cat} />
                    ))
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-[#F6F8FB] border border-[#D6E6FB] px-3 py-1 text-xs font-medium text-[#4E607A]">
                      Course pending
                    </span>
                  )}

                  {drivingTestEntries.length > 0 ? (
                    drivingTestEntries.map((entry, idx) => (
                      <span
                        key={`${entry.category ?? "test"}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF4FE] border border-[#BDD7FA] px-3 py-1 text-xs font-semibold text-[#102B50]"
                        data-testid="attendance-card-test-date"
                      >
                        <CalendarCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
                        <span>
                          {entry.category === "TWO_WHEELER"
                            ? "2W Test: "
                            : entry.category === "FOUR_WHEELER"
                              ? "4W Test: "
                              : "Driving Test: "}
                          {formatDrivingTestDate(entry.date)}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F8FB] border border-[#102B50]/[0.08] px-3 py-1 text-xs font-medium text-[#4E607A]"
                      data-testid="attendance-card-test-date"
                    >
                      <CalendarCheck className="h-3.5 w-3.5 text-[#7C8CA3]" />
                      <span>Driving Test: Not scheduled</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Course Completed Premium Banner */}
            {summary.isCourseCompleted && (
              <div
                className="rounded-2xl bg-gradient-to-r from-[#EAF9F1] via-[#F2FCF7] to-[#E6F0FD] border border-[#9EE0BC] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                data-testid="course-completed-banner"
              >
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-[#157A3B] text-white flex items-center justify-center shrink-0">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-[#102B50]">
                      Course Classes Completed ({summary.completedClasses}/
                      {summary.totalAllocatedClasses})
                    </p>
                    <p className="text-[11px] text-[#375145]">
                      {summary.attendanceCompletedAt
                        ? `Completed on ${formatIstShortDate(
                            summary.attendanceCompletedAt
                          )} • `
                        : ""}
                      Driving test eligibility and licence issuance remain
                      tracked separately by RTO schedules.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* BACK SIDE: Attendance Summary + Sequential Numbered Attendance Grid */}
        <section className="p-4 sm:p-6 space-y-5 bg-[#FCFDFE]">
          {/* Summary Metrics */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#102B50]">
                  Attendance Record Grid
                </h3>
                {summary.additionalClasses > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E6F0FD] border border-[#BDD7FA] text-[10.5px] font-semibold text-[#1E5BB8]">
                    +{summary.additionalClasses} extra allocated
                  </span>
                )}
              </div>

              {effectiveCanManageAllocation && (
                <button
                  type="button"
                  onClick={() => setAllocationOpen(true)}
                  data-testid="manage-allocation-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full veena-btn-secondary text-xs font-semibold text-[#1E5BB8]"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Manage Extra Classes
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-2xl bg-[#F0F5FC] border border-[#D6E6FB] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#4E607A]">
                  Total Allocated
                </p>
                <p
                  className="text-xl font-bold text-[#102B50] tabular-nums mt-0.5"
                  data-testid="summary-total-classes"
                >
                  {formatStatCount(summary.totalAllocatedClasses)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#EAF9F1] border border-[#BEEAD2] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#375145]">
                  Completed Classes
                </p>
                <p
                  className="text-xl font-bold text-[#157A3B] tabular-nums mt-0.5"
                  data-testid="summary-completed-classes"
                >
                  {formatStatCount(summary.completedClasses)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#EDF4FE] border border-[#BDD7FA] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#374B66]">
                  Remaining Classes
                </p>
                <p
                  className="text-xl font-bold text-[#1E5BB8] tabular-nums mt-0.5"
                  data-testid="summary-remaining-classes"
                >
                  {formatStatCount(summary.remainingClasses)}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[#D6E6FB] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#4E607A]">
                  Completion
                </p>
                <p
                  className="text-xl font-bold text-[#102B50] tabular-nums mt-0.5"
                  data-testid="summary-completion-percent"
                >
                  {summary.completionPercentage}%
                </p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div
                className="h-2.5 w-full rounded-full bg-[#E3EAF4] overflow-hidden shadow-[inset_0_1px_2px_rgba(16,43,80,0.08)]"
                role="progressbar"
                aria-valuenow={summary.completionPercentage}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Course attendance progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2D82F0] via-[#1E5BB8] to-[#114294] transition-[width] duration-500 ease-out"
                  style={{ width: `${summary.completionPercentage}%` }}
                />
              </div>

              {(summary.hasCombinedCourse ||
                summary.categoryBreakdown.twoWheeler > 0 ||
                summary.categoryBreakdown.fourWheeler > 0) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-semibold text-[#4E607A]">
                  <span>Category Breakdown:</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#D6E6FB] px-2.5 py-0.5 text-[#102B50]">
                    <MotorcycleOutlineIcon className="h-3.5 w-3.5 text-[#1E5BB8]" />
                    Two Wheeler: {summary.categoryBreakdown.twoWheeler}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#D6E6FB] px-2.5 py-0.5 text-[#102B50]">
                    <CarOutlineIcon className="h-3.5 w-3.5 text-[#1E5BB8]" />
                    Four Wheeler: {summary.categoryBreakdown.fourWheeler}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 5-Column Attendance Grid */}
          {summary.totalAllocatedClasses === 0 ? (
            <div className="rounded-2xl bg-[#F6F8FB] border border-dashed border-[#BBD7FA] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#102B50]">
                No Classes Allocated Yet
              </p>
              <p className="text-xs text-[#4E607A]">
                Assign a driving course to this student or authorize extra
                classes to activate the digital attendance grid.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Grid Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4E607A]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#EAF9F1] border border-[#45B976]" />
                    Completed (Tap for details)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#E6F0FD] border-2 border-[#1E5BB8]" />
                    Next Class
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#F6F8FB] border border-[#CBD5E1]" />
                    Pending
                  </span>
                </div>
                <span className="font-medium">
                  Classes 01 –{" "}
                  {String(summary.totalAllocatedClasses).padStart(2, "0")}
                </span>
              </div>

              {/* 5 Columns Grid */}
              <div
                className="grid grid-cols-5 gap-2 sm:gap-3"
                data-testid="attendance-grid"
              >
                {boxes.map((classNum) => {
                  const completedRecord = recordByClassNumber.get(classNum);
                  const isCompleted = Boolean(completedRecord);
                  const isNext = summary.nextClassNumber === classNum;
                  const formattedNum = String(classNum).padStart(2, "0");

                  if (isCompleted && completedRecord) {
                    const catShort =
                      completedRecord.vehicleCategory === "TWO_WHEELER"
                        ? "2W"
                        : completedRecord.vehicleCategory === "LMV"
                          ? "4W"
                          : completedRecord.vehicleCategory === "HEAVY"
                            ? "HV"
                            : null;

                    return (
                      <button
                        key={classNum}
                        type="button"
                        onClick={() => setDetailRecord(completedRecord)}
                        data-testid={`attendance-box-${classNum}`}
                        data-state="completed"
                        aria-label={`Class ${formattedNum} completed on ${formatIstShortDate(
                          completedRecord.dateKey
                        )}, tap to view details`}
                        className="group relative min-h-[62px] sm:min-h-[70px] rounded-2xl bg-[#EAF9F1] hover:bg-[#DCF6E8] active:scale-[0.97] border border-[#8CD9AD] shadow-[0_4px_12px_-6px_rgba(21,122,59,0.28)] flex flex-col items-center justify-center gap-0.5 p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#157A3B]"
                      >
                        {summary.hasCombinedCourse && catShort && (
                          <span className="absolute top-1 right-1.5 text-[9px] font-bold text-[#157A3B] opacity-85">
                            {catShort}
                          </span>
                        )}
                        <span className="h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-[#157A3B] text-white flex items-center justify-center shadow-xs">
                          <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                        </span>
                        <span className="text-[11px] sm:text-xs font-bold text-[#157A3B] tabular-nums">
                          {formattedNum}
                        </span>
                      </button>
                    );
                  }

                  if (isNext) {
                    return (
                      <button
                        key={classNum}
                        type="button"
                        disabled={!effectiveCanMark}
                        onClick={() => {
                          if (effectiveCanMark) setMarkModalClass(classNum);
                        }}
                        data-testid={`attendance-box-${classNum}`}
                        data-state="next"
                        aria-label={
                          effectiveCanMark
                            ? `Mark Class ${formattedNum} attendance`
                            : `Class ${formattedNum} is next scheduled class`
                        }
                        className={`relative min-h-[62px] sm:min-h-[70px] rounded-2xl bg-[#E6F0FD] border-2 border-[#1E5BB8] shadow-[0_6px_16px_-6px_rgba(30,91,184,0.35)] flex flex-col items-center justify-center gap-0.5 p-1.5 transition ${
                          effectiveCanMark
                            ? "cursor-pointer hover:bg-[#D8E9FC] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BB8]"
                            : "cursor-default opacity-95"
                        }`}
                      >
                        <span className="h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-[#1E5BB8] text-white flex items-center justify-center">
                          {effectiveCanMark ? (
                            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="text-[11px] sm:text-xs font-bold text-[#102B50] tabular-nums">
                          {formattedNum}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={classNum}
                      type="button"
                      disabled
                      data-testid={`attendance-box-${classNum}`}
                      data-state="pending"
                      aria-label={`Class ${formattedNum} pending`}
                      className="min-h-[62px] sm:min-h-[70px] rounded-2xl bg-[#F6F8FB] border border-[#102B50]/[0.09] flex flex-col items-center justify-center p-1.5 text-[#7C8CA3] cursor-not-allowed select-none"
                    >
                      <span className="text-xs sm:text-sm font-semibold tabular-nums">
                        {formattedNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Non-Credit / Absent Historical Records */}
          {nonCreditRecords.length > 0 && (
            <div className="pt-2 border-t border-[#102B50]/[0.07] space-y-2">
              <p className="text-xs font-bold text-[#4E607A] inline-flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-[#C48A20]" />
                Non-Credit / Absent Entries ({nonCreditRecords.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {nonCreditRecords.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setDetailRecord(rec)}
                    className="rounded-xl bg-white border border-[#E2E8F0] hover:border-[#BDD7FA] px-3 py-2 text-left flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#102B50]">
                        {formatIstShortDate(rec.dateKey)} •{" "}
                        {formatAttendanceVehicleLabel(rec.vehicleCategory)}
                      </p>
                      <p className="text-[11px] text-[#4E607A] truncate">
                        Instructor: {rec.instructor.fullName}
                      </p>
                    </div>
                    <StatusBadge status={rec.status} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </article>

      {/* Modals / Bottom Sheets */}
      {effectiveCanMark && markModalClass !== null && (
        <AttendanceMarkDialog
          open={markModalClass !== null}
          onClose={() => setMarkModalClass(null)}
          card={effectiveCard}
          classNumber={markModalClass}
          onMarked={handleMarked}
        />
      )}

      <AttendanceDetailModal
        open={detailRecord !== null}
        onClose={() => setDetailRecord(null)}
        record={detailRecord}
        card={effectiveCard}
        onCorrected={handleCorrected}
      />

      {effectiveCanManageAllocation && (
        <AttendanceAllocationModal
          open={allocationOpen}
          onClose={() => setAllocationOpen(false)}
          card={effectiveCard}
          onUpdated={handleAllocated}
        />
      )}
    </div>
  );
}
