"use client";

import { AlertCircle, Edit3 } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import { formatIstReadableDate, formatTime12h } from "@/lib/timezone";

export function StepBookingReview({
  bookingError,
  onStartFresh,
}: {
  bookingError: string | null;
  onStartFresh: () => void;
}) {
  const { initialData, draft, goToBookingStep } = useGuestApp();
  const sessionType = draft.sessionType ?? "H_PRACTICE";
  const practiceType = initialData.practiceTypes.find(
    (p) => p.sessionType === sessionType
  );
  const durationMinutes =
    practiceType?.defaultDurationMinutes ??
    (sessionType === "H_PRACTICE" ? 45 : 60);

  const authoritativeFee =
    draft.bookingFee ??
    (sessionType === "H_PRACTICE"
      ? initialData.fees.H_PRACTICE
      : initialData.fees.ROAD_PRACTICE);

  const trackName =
    sessionType === "H_PRACTICE"
      ? "H Practice Track (Four-wheeler)"
      : "Road Practice (On-road)";

  const preferredInstructor = draft.selectedInstructorId
    ? initialData.instructors.find((i) => i.id === draft.selectedInstructorId)?.user
        .fullName
    : null;

  const isLockedAfterCreation = Boolean(draft.createdBooking);

  return (
    <div className="space-y-6 veena-guest-fade">
      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Review your booking
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Please check your session details and total fee before continuing to payment.
        </p>
      </div>

      {isLockedAfterCreation && draft.createdBooking && (
        <div className="rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#102B50]">
              Booking reference {draft.createdBooking.bookingCode} is already reserved
            </p>
            <p className="text-[14px] text-[#4E607A]">
              Press Continue below to complete payment, or start a new booking if you want a
              different slot.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartFresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#102B50]/15 text-[14px] font-semibold text-[#102B50] shrink-0"
          >
            Start new booking
          </button>
        </div>
      )}

      {bookingError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-3 text-[15px] text-[#9E2E2B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span className="font-medium">{bookingError}</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => goToBookingStep(3)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-red-200 text-[14px] font-semibold text-[#9E2E2B]"
            >
              Choose another time slot
            </button>
          </div>
        </div>
      )}

      {/* Summary Details Card */}
      <div className="rounded-3xl bg-white border border-[#102B50]/12 divide-y divide-[#102B50]/8">
        {/* Practice Track */}
        <div className="p-5 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
              Practice track
            </p>
            <p className="text-[17px] font-bold text-[#102B50]">{trackName}</p>
            <p className="text-[14px] text-[#4E607A]">Session duration: {durationMinutes} minutes</p>
          </div>
          {!isLockedAfterCreation && (
            <button
              type="button"
              onClick={() => goToBookingStep(1)}
              className="min-h-[44px] px-3 rounded-xl text-[14px] font-semibold text-[#1E5BB8] hover:bg-[#E6F0FD] inline-flex items-center gap-1.5 shrink-0"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {/* Date */}
        <div className="p-5 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
              Practice date
            </p>
            <p className="text-[17px] font-bold text-[#102B50]">
              {draft.selectedDate ? formatIstReadableDate(draft.selectedDate) : "Not selected"}
            </p>
          </div>
          {!isLockedAfterCreation && (
            <button
              type="button"
              onClick={() => goToBookingStep(2)}
              className="min-h-[44px] px-3 rounded-xl text-[14px] font-semibold text-[#1E5BB8] hover:bg-[#E6F0FD] inline-flex items-center gap-1.5 shrink-0"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {/* Time Slot */}
        <div className="p-5 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
              Time slot
            </p>
            <p className="text-[17px] font-bold text-[#102B50]">
              {draft.selectedSlot
                ? `${formatTime12h(draft.selectedSlot.startTime)} – ${formatTime12h(draft.selectedSlot.endTime)}`
                : "Not selected"}
            </p>
          </div>
          {!isLockedAfterCreation && (
            <button
              type="button"
              onClick={() => goToBookingStep(3)}
              className="min-h-[44px] px-3 rounded-xl text-[14px] font-semibold text-[#1E5BB8] hover:bg-[#E6F0FD] inline-flex items-center gap-1.5 shrink-0"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {/* Guest Details */}
        <div className="p-5 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
              Guest details
            </p>
            <p className="text-[17px] font-bold text-[#102B50]">{draft.guestName.trim()}</p>
            <p className="text-[15px] text-[#4E607A]">{draft.guestPhone.trim()}</p>
            {draft.guestEmail.trim() && (
              <p className="text-[14px] text-[#4E607A]">{draft.guestEmail.trim()}</p>
            )}
            <p className="text-[14px] text-[#4E607A]">
              Instructor: {preferredInstructor ?? "Auto-assigned by office"}
            </p>
            {draft.notes.trim() && (
              <p className="text-[14px] text-[#4E607A]">Note: {draft.notes.trim()}</p>
            )}
          </div>
          {!isLockedAfterCreation && (
            <button
              type="button"
              onClick={() => goToBookingStep(4)}
              className="min-h-[44px] px-3 rounded-xl text-[14px] font-semibold text-[#1E5BB8] hover:bg-[#E6F0FD] inline-flex items-center gap-1.5 shrink-0"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>

      {/* Authoritative Fee Breakdown Card */}
      <div className="rounded-3xl bg-[#F0F5FC] border border-[#102B50]/12 p-5 sm:p-6 space-y-3">
        <h2 className="text-[17px] font-bold text-[#102B50]">Fee summary</h2>
        <div className="flex items-center justify-between text-[15px] text-[#4E607A]">
          <span>Practice session fee</span>
          <span className="font-semibold text-[#102B50]">₹{authoritativeFee}</span>
        </div>
        <div className="flex items-center justify-between text-[15px] text-[#4E607A]">
          <span>Additional charges</span>
          <span className="font-semibold text-[#102B50]">₹0</span>
        </div>
        <div className="pt-3 border-t border-[#102B50]/12 flex items-center justify-between">
          <span className="text-[17px] font-bold text-[#102B50]">Total payable</span>
          <span className="text-[22px] font-extrabold text-[#102B50]">
            ₹{authoritativeFee}
          </span>
        </div>
      </div>
    </div>
  );
}
