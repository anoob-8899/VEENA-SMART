"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { useIsMobileViewport } from "@/lib/viewport";
import { useGuestApp } from "../GuestAppContext";
import { StepTrackSelect } from "./StepTrackSelect";
import { StepDateSelect } from "./StepDateSelect";
import { StepSlotSelect } from "./StepSlotSelect";
import {
  StepGuestDetails,
  validateGuestDetailsInput,
} from "./StepGuestDetails";
import { StepBookingReview } from "./StepBookingReview";
import { StepPayment } from "./StepPayment";
import { StepConfirmation } from "./StepConfirmation";

const STEP_TITLES: Record<number, string> = {
  1: "Track",
  2: "Date",
  3: "Time",
  4: "Details",
  5: "Review",
  6: "Payment",
  7: "Done",
};

export function GuestBookingFlow() {
  const isMobile = useIsMobileViewport();
  const {
    initialData,
    bookingStep,
    draft,
    goToBookingStep,
    goBack,
    setBookingCreated,
    updateDraftBookingFee,
    setPaymentCompleted,
    startNewBooking,
  } = useGuestApp();

  const [showDetailsValidation, setShowDetailsValidation] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<string>(
    () => initialData.paymentGateway.supportedMethods[0] ?? "UPI"
  );
  const [transactionRef, setTransactionRef] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const inFlightBookingRef = useRef(false);
  const inFlightPaymentRef = useRef(false);

  const detailsValidation = validateGuestDetailsInput({
    guestName: draft.guestName,
    guestPhone: draft.guestPhone,
    guestEmail: draft.guestEmail,
  });
  const isDetailsValid =
    !detailsValidation.nameError &&
    !detailsValidation.phoneError &&
    !detailsValidation.emailError;

  const canContinue = (() => {
    if (bookingStep === 1) return draft.sessionType !== null;
    if (bookingStep === 2) return Boolean(draft.selectedDate);
    if (bookingStep === 3) {
      return Boolean(draft.selectedSlot || draft.selectedPracticeSessionId);
    }
    if (bookingStep === 4) {
      return true;
    }
    if (bookingStep === 5) return !submittingBooking;
    if (bookingStep === 6) {
      if (submittingPayment || !draft.createdBooking) return false;
      if (draft.createdBooking.reservationState === "EXPIRED") return false;
      if (paymentMethod !== "CASH" && transactionRef.trim().length < 4) return false;
      return true;
    }
    return false;
  })();

  async function submitBookingCreation() {
    if (draft.createdBooking) {
      goToBookingStep(6);
      return;
    }
    if (inFlightBookingRef.current) return;
    if (!draft.sessionType || !draft.selectedDate || (!draft.selectedSlot && !draft.selectedPracticeSessionId)) {
      setBookingError("Please select a practice track, date, and time slot.");
      return;
    }

    inFlightBookingRef.current = true;
    setSubmittingBooking(true);
    setBookingError(null);

    try {
      const res = await fetch("/api/guest/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName: draft.guestName.trim(),
          guestPhone: draft.guestPhone.trim(),
          guestEmail: draft.guestEmail.trim(),
          sessionType: draft.sessionType,
          scheduledDate: draft.selectedDate,
          startTime: draft.selectedSlot?.startTime,
          endTime: draft.selectedSlot?.endTime,
          instructorId: draft.selectedInstructorId || undefined,
          practiceSessionId: draft.selectedPracticeSessionId || undefined,
          notes: draft.notes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.booking) {
        setBookingError(json.error ?? "Unable to create booking. Please try again.");
        return;
      }

      const authoritativeFee =
        typeof json.feeAmount === "number"
          ? json.feeAmount
          : draft.sessionType === "H_PRACTICE"
            ? initialData.fees.H_PRACTICE
            : initialData.fees.ROAD_PRACTICE;

      setBookingCreated(json.booking, authoritativeFee);
      goToBookingStep(6);
    } catch {
      setBookingError("Network error while creating your booking. Please retry.");
    } finally {
      inFlightBookingRef.current = false;
      setSubmittingBooking(false);
    }
  }

  async function submitGuestPayment() {
    if (!draft.createdBooking || inFlightPaymentRef.current) return;
    if (paymentMethod !== "CASH" && transactionRef.trim().length < 4) {
      setPaymentError("Please enter your UPI or transaction reference number (min 4 characters).");
      return;
    }

    inFlightPaymentRef.current = true;
    setSubmittingPayment(true);
    setPaymentError(null);

    const authoritativeFee =
      draft.bookingFee ??
      (draft.createdBooking.sessionType === "ROAD_PRACTICE"
        ? initialData.fees.ROAD_PRACTICE
        : initialData.fees.H_PRACTICE);

    try {
      const res = await fetch("/api/guest/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: draft.createdBooking.bookingCode,
          ...(draft.guestPhone.trim() ? { guestPhone: draft.guestPhone.trim() } : {}),
          amountPaid: authoritativeFee,
          paymentMethod,
          transactionRef: transactionRef.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        payment?: Parameters<typeof setPaymentCompleted>[0];
        error?: string;
        code?: string;
        authoritativeFee?: number;
      };
      if (res.status === 409 && json.code === "FEE_CHANGED" && typeof json.authoritativeFee === "number") {
        updateDraftBookingFee(json.authoritativeFee);
        setPaymentError(
          json.error ??
            `The official session fee is ₹${json.authoritativeFee}. Please review the updated amount and submit again.`
        );
        return;
      }
      if (!res.ok || !json.payment) {
        setPaymentError(json.error ?? "Could not submit payment. Please verify and retry.");
        return;
      }
      setPaymentCompleted(json.payment);
      goToBookingStep(7);
    } catch {
      setPaymentError("Network error while submitting payment. Please try again.");
    } finally {
      inFlightPaymentRef.current = false;
      setSubmittingPayment(false);
    }
  }

  async function handleContinue() {
    if (bookingStep === 1 && draft.sessionType) {
      goToBookingStep(2);
      return;
    }
    if (bookingStep === 2 && draft.selectedDate) {
      goToBookingStep(3);
      return;
    }
    if (bookingStep === 3 && (draft.selectedSlot || draft.selectedPracticeSessionId)) {
      goToBookingStep(4);
      return;
    }
    if (bookingStep === 4) {
      setShowDetailsValidation(true);
      if (!isDetailsValid) return;
      setBookingError(null);
      goToBookingStep(5);
      return;
    }
    if (bookingStep === 5) {
      await submitBookingCreation();
      return;
    }
    if (bookingStep === 6) {
      await submitGuestPayment();
    }
  }

  const continueLabel = (() => {
    if (bookingStep === 5) {
      if (submittingBooking) return "Reserving slot...";
      if (draft.createdBooking) return "Continue to payment";
      return "Confirm & continue to payment";
    }
    if (bookingStep === 6) {
      if (submittingPayment) return "Submitting payment...";
      const fee =
        draft.bookingFee ??
        (draft.createdBooking?.sessionType === "ROAD_PRACTICE"
          ? initialData.fees.ROAD_PRACTICE
          : initialData.fees.H_PRACTICE);
      return `Submit payment (₹${fee})`;
    }
    return "Continue";
  })();

  const progressPct = Math.round((bookingStep / 7) * 100);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Step Header + Progress Bar */}
      {bookingStep < 7 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goBack}
              aria-label="Go to previous step"
              data-testid="guest-booking-back"
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/40 text-[15px] font-semibold text-[#102B50] inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>

            <div className="text-right">
              <span
                data-testid="guest-booking-step-label"
                className="text-[14px] font-bold text-[#102B50]"
              >
                Step {bookingStep} of 7
              </span>
              <span className="text-[14px] text-[#4E607A] ml-1.5">
                • {STEP_TITLES[bookingStep]}
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={bookingStep}
            aria-valuemin={1}
            aria-valuemax={7}
            aria-label={`Booking progress: step ${bookingStep} of 7`}
            className="h-2 w-full rounded-full bg-[#E6F0FD] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#1E5BB8] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Active Step Screen */}
      <div>
        {bookingStep === 1 && <StepTrackSelect />}
        {bookingStep === 2 && <StepDateSelect />}
        {bookingStep === 3 && <StepSlotSelect />}
        {bookingStep === 4 && (
          <StepGuestDetails
            validationErrors={detailsValidation}
            showValidation={showDetailsValidation}
          />
        )}
        {bookingStep === 5 && (
          <StepBookingReview
            bookingError={bookingError}
            onStartFresh={() => {
              setBookingError(null);
              setPaymentError(null);
              setTransactionRef("");
              startNewBooking();
            }}
          />
        )}
        {bookingStep === 6 && (
          <StepPayment
            paymentMethod={paymentMethod}
            onSelectMethod={(m) => {
              setPaymentMethod(m);
              setPaymentError(null);
            }}
            transactionRef={transactionRef}
            onChangeRef={(val) => {
              setTransactionRef(val);
              if (paymentError) setPaymentError(null);
            }}
            paymentError={paymentError}
            submitting={submittingPayment}
            onRetry={() => void submitGuestPayment()}
          />
        )}
        {bookingStep === 7 && <StepConfirmation />}
      </div>

      {/* Persistent Continue Action Bar (Steps 1–6) */}
      {bookingStep < 7 && (
        <div
          className={
            isMobile
              ? "fixed bottom-[calc(70px+env(safe-area-inset-bottom))] inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#102B50]/10 px-4 py-3"
              : "pt-2"
          }
        >
          <div className={isMobile ? "max-w-lg mx-auto" : ""}>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => void handleContinue()}
              data-testid="guest-booking-continue"
              className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] disabled:bg-[#102B50]/20 disabled:text-[#4E607A] disabled:cursor-not-allowed text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition shadow-[0_4px_14px_rgba(30,91,184,0.2)] disabled:shadow-none"
            >
              {(submittingBooking || submittingPayment) && (
                <Loader2 className="h-5 w-5 animate-spin" />
              )}
              <span>{continueLabel}</span>
              {!submittingBooking && !submittingPayment && (
                <ArrowRight className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
