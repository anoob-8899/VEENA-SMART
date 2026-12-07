"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { MobileBottomSheet } from "@/components/mobile/MobilePrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  correctAttendanceRecord,
  formatAttendanceVehicleLabel,
  type AttendanceCardPayload,
  type AttendanceCardRecord,
  type AttendanceStatusValue,
  type AttendanceVehicleCategoryValue,
} from "@/lib/portal/attendance";
import {
  formatIstReadableDate,
  formatIstShortDate,
  formatIstTimestampTime,
} from "@/lib/timezone";
import { useIsMobileViewport } from "@/lib/viewport";

interface AttendanceDetailModalProps {
  open: boolean;
  onClose: () => void;
  record: AttendanceCardRecord | null;
  card: AttendanceCardPayload;
  onCorrected: (updatedCard: AttendanceCardPayload) => void;
}

function DetailBody({
  record,
  card,
  onClose,
  onCorrected,
  submitting,
  setSubmitting,
}: {
  record: AttendanceCardRecord;
  card: AttendanceCardPayload;
  onClose: () => void;
  onCorrected: (updatedCard: AttendanceCardPayload) => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [editMode, setEditMode] = useState(false);
  const [status, setStatus] = useState<AttendanceStatusValue>(record.status);
  const [date, setDate] = useState(record.dateKey);
  const [vehicleCategory, setVehicleCategory] = useState<
    AttendanceVehicleCategoryValue | ""
  >(record.vehicleCategory ?? "");
  const [instructorId, setInstructorId] = useState(record.instructor.id);
  const [acknowledgement, setAcknowledgement] = useState(
    record.acknowledgement ?? ""
  );
  const [correctionNote, setCorrectionNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isCombined = card.student.course?.vehicleCategory === "LMV_MCWG";
  const canEditCategory = isCombined || !card.student.course;
  const markedTimeIst = formatIstTimestampTime(record.markedAt) ?? "—";
  const correctedTimeIst = record.correctedAt
    ? `${formatIstShortDate(record.correctedAt)} • ${
        formatIstTimestampTime(record.correctedAt) ?? ""
      }`
    : null;

  async function handleSaveCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await correctAttendanceRecord({
        id: record.id,
        status,
        correctionNote: correctionNote.trim(),
        date: date || undefined,
        vehicleCategory: canEditCategory
          ? vehicleCategory || null
          : undefined,
        instructorId: instructorId || undefined,
        acknowledgement: acknowledgement.trim() || null,
      });
      if (res.card) {
        onCorrected(res.card);
      }
      setEditMode(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save correction."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-[#D6E6FB] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-12 w-12 rounded-2xl flex flex-col items-center justify-center shrink-0 font-bold ${
              record.status === "ABSENT"
                ? "bg-red-50 text-[#B83B37] border border-red-200"
                : "bg-[#EAF9F1] text-[#157A3B] border border-[#BEEAD2]"
            }`}
          >
            {record.classNumber !== null ? (
              <>
                <span className="text-[9px] uppercase tracking-wider opacity-80">
                  Class
                </span>
                <span className="text-base leading-tight tabular-nums">
                  {String(record.classNumber).padStart(2, "0")}
                </span>
              </>
            ) : (
              <span className="text-xs">ABS</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#102B50] truncate">
              {record.classNumber !== null
                ? `Class #${String(record.classNumber).padStart(2, "0")}`
                : "Absent Entry (Non-Credit)"}
            </p>
            <p className="text-xs text-[#4E607A]">
              {formatIstReadableDate(record.dateKey)}
            </p>
          </div>
        </div>
        <StatusBadge status={record.status} />
      </div>

      <div className="rounded-2xl bg-white border border-[#D6E6FB] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Clock className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] text-[#4E607A]">Attendance Time (IST)</p>
            <p className="font-semibold text-[#102B50]">{markedTimeIst}</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <UserCheck className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] text-[#4E607A]">Instructor</p>
            <p className="font-semibold text-[#102B50]">
              {record.instructor.fullName}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Car className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] text-[#4E607A]">
              Course / Vehicle Category
            </p>
            <p className="font-semibold text-[#102B50]">
              {formatAttendanceVehicleLabel(
                record.vehicleCategory ?? card.student.course?.vehicleCategory
              )}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] text-[#4E607A]">Recorded By</p>
            <p className="font-semibold text-[#102B50]">
              {record.markedBy.fullName} ({record.markedBy.role})
            </p>
          </div>
        </div>

        {record.booking && (
          <div className="sm:col-span-2 pt-2 border-t border-[#102B50]/[0.07] flex items-start gap-2.5">
            <Calendar className="h-4 w-4 text-[#1E5BB8] shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] text-[#4E607A]">Associated Session</p>
              <p className="font-semibold text-[#102B50]">
                {record.booking.bookingCode} •{" "}
                {record.booking.sessionType.replace("_", " ")} (
                {record.booking.startTime}–{record.booking.endTime})
                {record.booking.vehicleRegistrationNumber
                  ? ` • ${record.booking.vehicleRegistrationNumber}`
                  : ""}
              </p>
            </div>
          </div>
        )}

        {record.acknowledgement && (
          <div className="sm:col-span-2 pt-2 border-t border-[#102B50]/[0.07]">
            <p className="text-[11px] text-[#4E607A]">
              Acknowledgement / Remarks
            </p>
            <p className="font-medium text-[#102B50] mt-0.5">
              {record.acknowledgement}
            </p>
          </div>
        )}
      </div>

      {(record.correctionNote || record.correctionHistory.length > 0) && (
        <div className="rounded-2xl bg-[#F0F5FC] border border-[#CFE1FB] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#102B50]">
              <History className="h-3.5 w-3.5 text-[#1E5BB8]" />
              Correction Audit History
            </span>
            {correctedTimeIst && (
              <span className="text-[10px] font-medium text-[#4E607A]">
                Updated {correctedTimeIst}
              </span>
            )}
          </div>

          {record.correctionHistory.length > 0 ? (
            <div className="space-y-2">
              {record.correctionHistory.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-white/90 border border-white p-2.5 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#102B50]">
                      {log.correctedByName} ({log.correctedByRole})
                    </span>
                    <span className="text-[#4E607A]">
                      {formatIstShortDate(log.createdAt)}{" "}
                      {formatIstTimestampTime(log.createdAt) ?? ""}
                    </span>
                  </div>
                  <p className="text-[#102B50]">
                    <span className="font-semibold">Change:</span>{" "}
                    {log.previousStatus}
                    {log.previousClassNumber
                      ? ` (#${log.previousClassNumber})`
                      : ""}{" "}
                    → {log.newStatus}
                    {log.newClassNumber ? ` (#${log.newClassNumber})` : ""}
                    {log.previousVehicleCategory !== log.newVehicleCategory
                      ? ` • ${formatAttendanceVehicleLabel(
                          log.previousVehicleCategory
                        )} → ${formatAttendanceVehicleLabel(
                          log.newVehicleCategory
                        )}`
                      : ""}
                  </p>
                  <p className="text-[#4E607A]">
                    <span className="font-semibold text-[#102B50]">Reason:</span>{" "}
                    {log.reason}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#4E607A]">{record.correctionNote}</p>
          )}
        </div>
      )}

      {card.permissions.canCorrect && !editMode && (
        <button
          type="button"
          onClick={() => setEditMode(true)}
          data-testid="open-admin-correction-btn"
          className="w-full min-h-[42px] veena-btn-secondary text-xs font-semibold text-[#1E5BB8] inline-flex items-center justify-center gap-1.5"
        >
          <Edit3 className="h-3.5 w-3.5" />
          Correct Attendance Record (Admin)
        </button>
      )}

      {card.permissions.canCorrect && editMode && (
        <form
          onSubmit={handleSaveCorrection}
          className="rounded-2xl bg-white border border-[#BBD7FA] p-4 space-y-3"
          data-testid="admin-correction-form"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#102B50]">
              Admin Attendance Correction
            </h3>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setEditMode(false)}
              className="text-xs font-semibold text-[#4E607A] hover:text-[#102B50]"
            >
              Cancel
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
              {error}
            </div>
          )}

          {status === "ABSENT" && record.status !== "ABSENT" && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-[#8E6111] flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Marking this class as Absent removes its completed class credit
                and shifts subsequent completed class numbers down sequentially.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as AttendanceStatusValue)
                }
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              >
                <option value="PRESENT">Present</option>
                <option value="LATE">Late</option>
                <option value="ABSENT">Absent (Void Class Credit)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
                Date (IST)
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 veena-input text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {canEditCategory && (
              <div>
                <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
                  Vehicle Category
                </label>
                <select
                  value={vehicleCategory}
                  onChange={(e) =>
                    setVehicleCategory(
                      e.target.value as AttendanceVehicleCategoryValue | ""
                    )
                  }
                  className="w-full px-3 py-2 veena-input text-xs font-semibold"
                >
                  <option value="TWO_WHEELER">Two Wheeler</option>
                  <option value="LMV">Four Wheeler (LMV)</option>
                  {!isCombined && <option value="HEAVY">Heavy Vehicle</option>}
                </select>
              </div>
            )}

            {card.instructors.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
                  Instructor
                </label>
                <select
                  value={instructorId}
                  onChange={(e) => setInstructorId(e.target.value)}
                  className="w-full px-3 py-2 veena-input text-xs font-semibold"
                >
                  {card.instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
              Acknowledgement / Remarks
            </label>
            <input
              type="text"
              maxLength={120}
              value={acknowledgement}
              onChange={(e) => setAcknowledgement(e.target.value)}
              className="w-full px-3 py-2 veena-input text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#102B50] mb-1">
              Correction Reason (Required, min 5 characters)
            </label>
            <textarea
              required
              minLength={5}
              rows={2}
              placeholder="Explain why this attendance record is being corrected..."
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              className="w-full px-3 py-2 veena-input text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="save-admin-correction-btn"
            className="w-full min-h-[42px] rounded-xl bg-[#1E5BB8] hover:bg-[#154A9E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting
              ? "Saving Correction..."
              : "Save Audit-Logged Correction"}
          </button>
        </form>
      )}
    </div>
  );
}

export function AttendanceDetailModal({
  open,
  onClose,
  record,
  card,
  onCorrected,
}: AttendanceDetailModalProps) {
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

  if (!open || !record) return null;

  const body = (
    <DetailBody
      key={record.id}
      record={record}
      card={card}
      onClose={onClose}
      onCorrected={onCorrected}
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
        title={
          record.classNumber !== null
            ? `Class #${String(record.classNumber).padStart(2, "0")} Details`
            : "Attendance Record Details"
        }
        subtitle={card.student.fullName}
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
      aria-label="Attendance Details"
      data-testid="attendance-detail-dialog"
    >
      <div
        className="fixed inset-0 bg-[#102B50]/35 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />
      <div className="relative z-10 w-full max-w-lg rounded-3xl bg-[#F6F8FB] border border-white/95 shadow-[0_24px_60px_-14px_rgba(16,43,80,0.28)] overflow-hidden veena-modal-enter">
        <div className="px-5 py-4 bg-white/85 border-b border-[#102B50]/[0.07] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#102B50]">
              {record.classNumber !== null
                ? `Class #${String(record.classNumber).padStart(2, "0")} — Attendance Details`
                : "Attendance Record Details"}
            </h2>
            <p className="text-xs text-[#4E607A] mt-0.5">
              {card.student.fullName} ({card.student.studentCode})
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close attendance details"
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
