"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Copy, Check } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import { formatIstReadableDate, formatTime12h } from "@/lib/timezone";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function StepConfirmation() {
  const {
    draft,
    openHistoryDetail,
    setTab,
    startNewBooking,
  } = useGuestApp();
  const [copied, setCopied] = useState(false);

  const booking = draft.createdBooking;
  const receipt = draft.paymentReceipt;

  if (!booking) {
    return (
      <div className="rounded-3xl bg-white border border-[#102B50]/12 p-7 text-center space-y-4">
        <p className="text-[17px] font-semibold text-[#102B50]">
          No active booking confirmation to display.
        </p>
        <button
          type="button"
          onClick={() => startNewBooking()}
          className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#1E5BB8] text-white text-[16px] font-semibold"
        >
          Book a practice session
        </button>
      </div>
    );
  }

  const isFullyConfirmedAndPaid =
    booking.status === "CONFIRMED" && receipt?.status === "PAID";
  const trackLabel =
    booking.sessionType === "H_PRACTICE"
      ? "H Practice Track (Four-wheeler)"
      : "Road Practice (On-road)";

  async function handleCopyCode() {
    if (!booking) return;
    try {
      await navigator.clipboard.writeText(booking.bookingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard unavailability
    }
  }

  return (
    <div className="space-y-6 veena-guest-fade">
      {/* Reassuring Header Card */}
      <div className="rounded-3xl bg-white border border-[#1E5BB8]/20 p-6 sm:p-8 text-center space-y-4 shadow-[0_2px_14px_rgba(16,43,80,0.05)]">
        <div
          className={`h-16 w-16 rounded-full mx-auto flex items-center justify-center ${
            isFullyConfirmedAndPaid
              ? "bg-emerald-50 text-emerald-700"
              : "bg-[#E6F0FD] text-[#1E5BB8]"
          }`}
        >
          {isFullyConfirmedAndPaid ? (
            <CheckCircle2 className="h-9 w-9" />
          ) : (
            <Clock className="h-9 w-9" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
            {isFullyConfirmedAndPaid ? "Booking Confirmed" : "Booking Request Received"}
          </h1>
          <p className="text-[16px] text-[#4E607A] max-w-md mx-auto leading-relaxed">
            {isFullyConfirmedAndPaid
              ? "Your practice session and payment have been verified."
              : "Your booking reference and payment receipt have been recorded. Veena Driving School office staff will verify your payment to confirm your slot."}
          </p>
        </div>

        {/* Booking Reference Pill */}
        <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#F0F5FC] border border-[#102B50]/12">
          <div className="text-left">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#4E607A]">
              Booking reference
            </span>
            <span
              data-testid="guest-confirmation-code"
              className="text-[20px] font-extrabold tracking-wide text-[#102B50]"
            >
              {booking.bookingCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            aria-label="Copy booking reference"
            className="min-h-[42px] px-3 rounded-xl bg-white border border-[#102B50]/12 text-[13px] font-semibold text-[#102B50] inline-flex items-center gap-1.5 hover:bg-[#E6F0FD]"
          >
            {copied ? <Check className="h-4 w-4 text-[#1E5BB8]" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {/* Verified Summary Card */}
      <div className="rounded-3xl bg-white border border-[#102B50]/12 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#102B50]/8">
          <span className="text-[15px] font-bold text-[#102B50]">Booking status</span>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            {booking.queuePosition && (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#9B6B16] text-[12px] font-semibold">
                Queue #{booking.queuePosition}
              </span>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[15px]">
          <div>
            <dt className="text-[13px] font-semibold text-[#4E607A]">Practice track</dt>
            <dd className="font-bold text-[#102B50] mt-0.5">{trackLabel}</dd>
          </div>
          <div>
            <dt className="text-[13px] font-semibold text-[#4E607A]">Date &amp; time</dt>
            <dd className="font-bold text-[#102B50] mt-0.5">
              {formatIstReadableDate(booking.scheduledDate)} • {formatTime12h(booking.startTime)} –{" "}
              {formatTime12h(booking.endTime)}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] font-semibold text-[#4E607A]">Instructor</dt>
            <dd className="font-semibold text-[#102B50] mt-0.5">
              {booking.instructor?.user.fullName ?? "Assigned by Office"}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] font-semibold text-[#4E607A]">Payment verification</dt>
            <dd className="font-semibold text-[#102B50] mt-0.5 flex items-center gap-2 flex-wrap">
              {receipt ? (
                <>
                  <span>
                    {receipt.status === "PAID" ? "Paid" : "Pending Office Verification"}
                  </span>
                  <StatusBadge status={receipt.status} />
                </>
              ) : (
                <span>Not submitted yet</span>
              )}
            </dd>
          </div>
          {receipt && (
            <>
              <div>
                <dt className="text-[13px] font-semibold text-[#4E607A]">Receipt number</dt>
                <dd className="font-bold text-[#102B50] mt-0.5">{receipt.receiptNumber}</dd>
              </div>
              <div>
                <dt className="text-[13px] font-semibold text-[#4E607A]">Amount submitted</dt>
                <dd className="font-bold text-[#102B50] mt-0.5">
                  ₹{receipt.amountPaid} ({receipt.paymentMethod.replace(/_/g, " ")})
                </dd>
              </div>
            </>
          )}
        </dl>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={() => openHistoryDetail(booking.bookingCode)}
          className="flex-1 min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] text-white text-[16px] font-semibold transition"
        >
          View booking
        </button>
        <button
          type="button"
          onClick={() => {
            startNewBooking();
            setTab("home");
          }}
          className="flex-1 min-h-[54px] px-6 py-3.5 rounded-2xl bg-white hover:bg-[#F0F5FC] border border-[#102B50]/15 text-[#102B50] text-[16px] font-semibold transition"
        >
          Return to Home
        </button>
      </div>
    </div>
  );
}
