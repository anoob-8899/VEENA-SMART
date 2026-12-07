"use client";

import { AlertCircle, Check, Clock, CreditCard, Info, ShieldCheck } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import { formatIstTimestampTime } from "@/lib/timezone";

const METHOD_META: Record<
  string,
  { label: string; hint: string }
> = {
  UPI: {
    label: "UPI",
    hint: "Pay via Google Pay, PhonePe, Paytm, or BHIM and enter your UPI reference ID.",
  },
  BANK_TRANSFER: {
    label: "Bank Transfer",
    hint: "IMPS / NEFT / RTGS transfer — enter your bank reference number.",
  },
  CARD: {
    label: "Card (Office POS Receipt)",
    hint: "Paid by debit or credit card at the school office — enter your POS receipt reference.",
  },
  CASH: {
    label: "Pay at School Office (Cash)",
    hint: "Pay in person at the Changanassery office counter before your session.",
  },
  ONLINE_GATEWAY: {
    label: "Online Payment Gateway",
    hint: "Instant online checkout reference.",
  },
};

export function StepPayment({
  paymentMethod,
  onSelectMethod,
  transactionRef,
  onChangeRef,
  paymentError,
  submitting,
  onRetry,
}: {
  paymentMethod: string;
  onSelectMethod: (method: string) => void;
  transactionRef: string;
  onChangeRef: (val: string) => void;
  paymentError: string | null;
  submitting: boolean;
  onRetry: () => void;
}) {
  const { initialData, draft } = useGuestApp();
  const booking = draft.createdBooking;
  const supportedMethods = initialData.paymentGateway.supportedMethods;
  const onlineConfigured = initialData.paymentGateway.onlineGatewayConfigured;

  const amount =
    draft.bookingFee ??
    (booking?.sessionType === "ROAD_PRACTICE"
      ? initialData.fees.ROAD_PRACTICE
      : initialData.fees.H_PRACTICE);

  const holdTimeIst = formatIstTimestampTime(booking?.holdExpiresAt);

  return (
    <div className="space-y-6 veena-guest-fade">
      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Complete payment
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Submit your payment details for booking{" "}
          <strong className="text-[#102B50]">{booking?.bookingCode}</strong>.
        </p>
        {holdTimeIst && (
          <p className="text-[14px] text-[#1E5BB8] font-medium inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              Your temporary slot hold is reserved until {holdTimeIst} IST while you submit payment.
            </span>
          </p>
        )}
      </div>

      {/* Amount Banner */}
      <div className="rounded-3xl bg-[#102B50] text-white p-5 sm:p-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-wider text-white/75">
            Official session fee
          </p>
          <p className="text-[28px] font-extrabold leading-tight mt-0.5">₹{amount}</p>
        </div>
        <div className="h-12 w-12 rounded-2xl bg-white/12 flex items-center justify-center shrink-0">
          <CreditCard className="h-6 w-6 text-white" />
        </div>
      </div>

      {/* Honest Gateway / Office Verification Notice */}
      {!onlineConfigured && (
        <div className="rounded-2xl bg-[#E6F0FD]/80 border border-[#1E5BB8]/25 p-4 flex items-start gap-3">
          <Info className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-[15px] font-bold text-[#102B50]">
              Office verification workflow
            </p>
            <p className="text-[14px] text-[#4E607A] leading-relaxed">
              Instant online card/gateway checkout is not configured yet. Submit your UPI, bank
              transfer, card reference, or choose Cash at the office — Veena Driving School staff
              will verify your receipt before confirming the slot.
            </p>
          </div>
        </div>
      )}

      {/* Payment Method Radio Cards */}
      <div className="space-y-3">
        <h2 className="text-[16px] font-bold text-[#102B50]">Select payment method</h2>
        <div role="radiogroup" aria-label="Payment method" className="space-y-2.5">
          {supportedMethods.map((method) => {
            const selected = paymentMethod === method;
            const meta = METHOD_META[method] ?? {
              label: method.replace(/_/g, " "),
              hint: "Enter your transaction reference.",
            };
            return (
              <button
                key={method}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={submitting}
                onClick={() => onSelectMethod(method)}
                data-testid={`guest-pay-method-${method}`}
                className={`w-full min-h-[64px] text-left rounded-2xl p-4 transition flex items-start justify-between gap-3 ${
                  selected
                    ? "bg-[#E6F0FD]/80 border-2 border-[#1E5BB8]"
                    : "bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/40"
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-[16px] font-bold text-[#102B50]">{meta.label}</p>
                  <p className="text-[14px] text-[#4E607A]">{meta.hint}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={`h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                    selected
                      ? "bg-[#1E5BB8] border-[#1E5BB8] text-white"
                      : "bg-white border-[#102B50]/25 text-transparent"
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Transaction Reference Input */}
      <div className="rounded-3xl bg-white border border-[#102B50]/12 p-5 space-y-2.5">
        <label
          htmlFor="guest-transaction-ref"
          className="block text-[15px] font-bold text-[#102B50]"
        >
          {paymentMethod === "CASH"
            ? "Office counter note (optional)"
            : "UPI / Transaction reference number"}
          {paymentMethod !== "CASH" && (
            <span className="text-[#C84B47] ml-1" aria-hidden="true">*</span>
          )}
        </label>
        <input
          id="guest-transaction-ref"
          type="text"
          maxLength={120}
          disabled={submitting}
          value={transactionRef}
          onChange={(e) => onChangeRef(e.target.value)}
          placeholder={
            paymentMethod === "CASH"
              ? "e.g., Will pay at office before session"
              : "e.g., UPI-4192837465"
          }
          className="w-full h-[54px] rounded-2xl bg-[#F0F5FC] border border-[#102B50]/15 px-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] focus:outline-none focus:bg-white focus:border-[#1E5BB8] focus:ring-3 focus:ring-[#1E5BB8]/15"
        />
        <p className="text-[13px] text-[#4E607A] flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#1E5BB8] shrink-0" />
          <span>Amount is verified on the server against official school fees.</span>
        </p>
      </div>

      {paymentError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[15px] text-[#9E2E2B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span className="font-medium">{paymentError}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[42px] px-4 py-1.5 rounded-xl bg-white border border-red-200 text-[14px] font-semibold shrink-0"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
