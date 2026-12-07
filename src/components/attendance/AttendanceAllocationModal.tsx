"use client";

import { useEffect, useState } from "react";
import { Layers, X } from "lucide-react";
import { MobileBottomSheet } from "@/components/mobile/MobilePrimitives";
import {
  updateStudentAdditionalClasses,
  type AttendanceCardPayload,
} from "@/lib/portal/attendance";
import { useIsMobileViewport } from "@/lib/viewport";

interface AttendanceAllocationModalProps {
  open: boolean;
  onClose: () => void;
  card: AttendanceCardPayload;
  onUpdated: (updatedCard: AttendanceCardPayload) => void;
}

function AllocationFormBody({
  card,
  onClose,
  onUpdated,
  submitting,
  setSubmitting,
}: {
  card: AttendanceCardPayload;
  onClose: () => void;
  onUpdated: (updatedCard: AttendanceCardPayload) => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [additionalClasses, setAdditionalClasses] = useState<number>(
    card.summary.additionalClasses
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const base = card.summary.baseAllocatedClasses;
  const minAdditional = Math.max(0, card.summary.completedClasses - base);
  const nextTotal = base + Math.max(0, additionalClasses);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await updateStudentAdditionalClasses({
        studentId: card.student.id,
        additionalClasses,
        reason: reason.trim(),
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update allocation."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-2xl bg-[#F0F5FC] border border-[#CFE1FB] p-3.5 space-y-2 text-xs">
        <p className="font-bold text-[#102B50]">{card.student.fullName}</p>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-xl bg-white p-2.5 border border-white">
            <p className="text-[10px] text-[#4E607A]">Base Course</p>
            <p className="text-sm font-bold text-[#102B50] tabular-nums">
              {base}
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-white">
            <p className="text-[10px] text-[#4E607A]">Additional</p>
            <p className="text-sm font-bold text-[#1E5BB8] tabular-nums">
              +{additionalClasses}
            </p>
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-white">
            <p className="text-[10px] text-[#4E607A]">New Total</p>
            <p className="text-sm font-bold text-[#102B50] tabular-nums">
              {nextTotal}
            </p>
          </div>
        </div>
        <p className="text-[11px] text-[#4E607A]">
          Completed classes so far: {card.summary.completedClasses}
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
          {error}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-[#102B50] mb-1">
          Additional Authorized Classes (0 – 60)
        </label>
        <input
          type="number"
          required
          min={minAdditional}
          max={60}
          value={additionalClasses}
          onChange={(e) =>
            setAdditionalClasses(Math.max(0, Number(e.target.value) || 0))
          }
          className="w-full px-3 py-2.5 veena-input text-sm font-semibold"
        />
        <div className="flex flex-wrap gap-1.5 mt-2">
          {[5, 10, 15].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() =>
                setAdditionalClasses(
                  Math.min(60, card.summary.additionalClasses + preset)
                )
              }
              className="px-2.5 py-1 rounded-lg veena-btn-secondary text-[11px] font-semibold"
            >
              +{preset} classes
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#102B50] mb-1">
          Authorization Reason (Required)
        </label>
        <textarea
          required
          minLength={3}
          rows={2}
          placeholder="e.g., Extra H-track practice sessions approved before RTO test"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full px-3 py-2.5 veena-input text-xs"
        />
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="flex-1 min-h-[44px] veena-btn-secondary text-xs font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          data-testid="save-allocation-btn"
          className="flex-1 min-h-[44px] rounded-[14px] bg-[#1E5BB8] hover:bg-[#154A9E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          <Layers className="h-4 w-4" />
          {submitting ? "Updating..." : "Save Allocation"}
        </button>
      </div>
    </form>
  );
}

export function AttendanceAllocationModal({
  open,
  onClose,
  card,
  onUpdated,
}: AttendanceAllocationModalProps) {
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
    <AllocationFormBody
      key={`${card.student.id}-${card.summary.additionalClasses}`}
      card={card}
      onClose={onClose}
      onUpdated={onUpdated}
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
        title="Manage Additional Classes"
        subtitle={card.student.studentCode}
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
      aria-label="Manage Additional Classes"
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
              Manage Additional Classes
            </h2>
            <p className="text-xs text-[#4E607A] mt-0.5">
              Admin class allocation adjustment
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 rounded-full veena-btn-secondary flex items-center justify-center text-[#102B50]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{body}</div>
      </div>
    </div>
  );
}
