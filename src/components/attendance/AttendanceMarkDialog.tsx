"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, UserCheck, X } from "lucide-react";
import { MobileBottomSheet } from "@/components/mobile/MobilePrimitives";
import {
  CarOutlineIcon,
  MotorcycleOutlineIcon,
} from "@/components/profile/ProfileCardDecorations";
import {
  formatAttendanceVehicleLabel,
  markAttendanceRecord,
  type AttendanceCardPayload,
  type AttendanceStatusValue,
  type AttendanceVehicleCategoryValue,
} from "@/lib/portal/attendance";
import { formatIstReadableDate, getIstDateKey } from "@/lib/timezone";
import { useIsMobileViewport } from "@/lib/viewport";

interface AttendanceMarkDialogProps {
  open: boolean;
  onClose: () => void;
  card: AttendanceCardPayload;
  classNumber: number;
  onMarked: (updatedCard: AttendanceCardPayload, classNumber: number) => void;
}

function MarkFormBody({
  card,
  classNumber,
  onClose,
  onMarked,
  submitting,
  setSubmitting,
}: {
  card: AttendanceCardPayload;
  classNumber: number;
  onClose: () => void;
  onMarked: (updatedCard: AttendanceCardPayload, classNumber: number) => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const isCombined = card.student.course?.vehicleCategory === "LMV_MCWG";
  const courseCategory = card.student.course?.vehicleCategory ?? null;

  const defaultVehicleCategory: AttendanceVehicleCategoryValue =
    courseCategory === "TWO_WHEELER"
      ? "TWO_WHEELER"
      : courseCategory === "HEAVY"
        ? "HEAVY"
        : "LMV";

  const defaultInstructorId =
    card.student.assignedInstructor?.id ?? card.instructors[0]?.id ?? "";

  const [date, setDate] = useState<string>(() => getIstDateKey());
  const [status, setStatus] = useState<AttendanceStatusValue>("PRESENT");
  const [vehicleCategory, setVehicleCategory] =
    useState<AttendanceVehicleCategoryValue>(defaultVehicleCategory);
  const [instructorId, setInstructorId] = useState<string>(defaultInstructorId);
  const [bookingId, setBookingId] = useState<string>(
    card.todayEligibleBookings[0]?.id ?? ""
  );
  const [acknowledgement, setAcknowledgement] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const currentInstructorName =
    card.instructors.find((i) => i.id === instructorId)?.fullName ??
    card.student.assignedInstructor?.fullName ??
    "Assigned Instructor";

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await markAttendanceRecord({
        studentId: card.student.id,
        instructorId: instructorId || undefined,
        bookingId: bookingId || undefined,
        classNumber,
        vehicleCategory:
          courseCategory || isCombined ? vehicleCategory : undefined,
        date,
        status,
        acknowledgement: acknowledgement.trim() || undefined,
      });

      if (res.card) {
        onMarked(res.card, classNumber);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to confirm attendance."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleConfirm} className="space-y-4">
      <div className="rounded-2xl bg-[#F0F5FC] border border-[#CFE1FB] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4E607A]">
              Student
            </p>
            <p className="text-sm font-bold text-[#102B50]">
              {card.student.fullName}
            </p>
            <p className="text-[11px] font-medium text-[#4E607A]">
              {card.student.studentCode}
            </p>
          </div>
          <div className="h-12 w-14 rounded-2xl bg-[#1E5BB8] text-white flex flex-col items-center justify-center shadow-sm shrink-0">
            <span className="text-[9px] uppercase tracking-wider opacity-85">
              Class
            </span>
            <span className="text-base font-bold tabular-nums leading-tight">
              #{String(classNumber).padStart(2, "0")}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#102B50]/[0.08] text-xs">
          <div className="flex items-center gap-1.5 text-[#102B50] min-w-0">
            <Calendar className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
            <span className="truncate font-medium">
              {formatIstReadableDate(date)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[#102B50] min-w-0">
            <UserCheck className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
            <span className="truncate font-medium">{currentInstructorName}</span>
          </div>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-[#102B50]">
          Vehicle / Course Category
        </label>
        {isCombined || !courseCategory ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVehicleCategory("TWO_WHEELER")}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition ${
                vehicleCategory === "TWO_WHEELER"
                  ? "bg-[#E6F0FD] border-[#1E5BB8] text-[#102B50] shadow-xs"
                  : "bg-white border-[#D6E6FB] text-[#4E607A]"
              }`}
            >
              <MotorcycleOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
              Two Wheeler
            </button>
            <button
              type="button"
              onClick={() => setVehicleCategory("LMV")}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition ${
                vehicleCategory === "LMV"
                  ? "bg-[#E6F0FD] border-[#1E5BB8] text-[#102B50] shadow-xs"
                  : "bg-white border-[#D6E6FB] text-[#4E607A]"
              }`}
            >
              <CarOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
              Four Wheeler
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#D4E3F8] px-3 py-2 text-xs font-semibold text-[#102B50]">
            {vehicleCategory === "TWO_WHEELER" ? (
              <MotorcycleOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
            ) : (
              <CarOutlineIcon className="h-4 w-4 text-[#1E5BB8]" />
            )}
            <span>{formatAttendanceVehicleLabel(vehicleCategory)}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Attendance Date (IST)
          </label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-xs font-semibold"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as AttendanceStatusValue)}
            className="w-full px-3 py-2.5 veena-input text-xs font-semibold"
          >
            <option value="PRESENT">Present (Class Completed)</option>
            <option value="LATE">Late (Class Completed)</option>
          </select>
        </div>
      </div>

      {card.permissions.canCorrect && card.instructors.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Instructor
          </label>
          <select
            required
            value={instructorId}
            onChange={(e) => setInstructorId(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-xs font-semibold"
          >
            <option value="">Select Instructor...</option>
            {card.instructors.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.fullName} ({inst.instructorCode})
              </option>
            ))}
          </select>
        </div>
      )}

      {card.todayEligibleBookings.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Link Today&apos;s Session (Optional)
          </label>
          <select
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
            className="w-full px-3 py-2.5 veena-input text-xs font-semibold"
          >
            <option value="">Auto / General Class Entry</option>
            {card.todayEligibleBookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bookingCode} • {b.sessionType.replace("_", " ")} ({b.startTime}–
                {b.endTime})
                {b.vehicleRegistrationNumber
                  ? ` • ${b.vehicleRegistrationNumber}`
                  : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-[#102B50] mb-1">
          Student Acknowledgement / Remarks (Optional)
        </label>
        <input
          type="text"
          maxLength={120}
          placeholder="e.g., H-track reverse practice completed"
          value={acknowledgement}
          onChange={(e) => setAcknowledgement(e.target.value)}
          className="w-full px-3 py-2.5 veena-input text-xs"
        />
      </div>

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="flex-1 min-h-[44px] px-4 py-2.5 veena-btn-secondary text-xs font-semibold disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          data-testid="confirm-attendance-btn"
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-[14px] bg-[#1E5BB8] hover:bg-[#154A9E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-[0_8px_20px_-6px_rgba(30,91,184,0.45)] transition disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {submitting ? "Saving..." : "Confirm Attendance"}
        </button>
      </div>
    </form>
  );
}

export function AttendanceMarkDialog({
  open,
  onClose,
  card,
  classNumber,
  onMarked,
}: AttendanceMarkDialogProps) {
  const isMobile = useIsMobileViewport();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || isMobile === true) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isMobile, submitting, onClose]);

  if (!open) return null;

  const body = (
    <MarkFormBody
      key={`${card.student.id}-${classNumber}`}
      card={card}
      classNumber={classNumber}
      onClose={onClose}
      onMarked={onMarked}
      submitting={submitting}
      setSubmitting={setSubmitting}
    />
  );

  if (isMobile === true) {
    return (
      <MobileBottomSheet
        open={open}
        onClose={() => {
          if (!submitting) onClose();
        }}
        title={`Mark Class #${String(classNumber).padStart(2, "0")}`}
        subtitle={`${card.student.fullName} • ${card.student.studentCode}`}
      >
        {body}
      </MobileBottomSheet>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Mark Class ${classNumber} Attendance`}
      data-testid="attendance-mark-dialog"
    >
      <div
        className="fixed inset-0 bg-[#102B50]/35 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#F6F8FB] border border-white/95 shadow-[0_24px_60px_-14px_rgba(16,43,80,0.28)] overflow-hidden veena-modal-enter">
        <div className="px-5 py-4 bg-white/85 border-b border-[#102B50]/[0.07] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#102B50]">
              Confirm Attendance — Class #{String(classNumber).padStart(2, "0")}
            </h2>
            <p className="text-xs text-[#4E607A] mt-0.5">
              Permanent digital attendance card entry
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="h-8 w-8 rounded-full veena-btn-secondary flex items-center justify-center text-[#102B50]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[82vh] overflow-y-auto">{body}</div>
      </div>
    </div>
  );
}
