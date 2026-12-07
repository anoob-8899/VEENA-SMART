"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Phone, ShieldCheck, User } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";

export interface GuestDetailsValidation {
  nameError?: string;
  phoneError?: string;
  emailError?: string;
}

export function validateGuestDetailsInput(fields: {
  guestName: string;
  guestPhone: string;
  guestEmail: string;
}): GuestDetailsValidation {
  const errors: GuestDetailsValidation = {};
  const trimmedName = fields.guestName.trim();
  if (trimmedName.length < 2) {
    errors.nameError = "Please enter your full name (at least 2 characters).";
  }

  const digits = fields.guestPhone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    errors.phoneError = "Please enter a valid 10-digit mobile number.";
  }

  const trimmedEmail = fields.guestEmail.trim();
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.emailError = "Please enter a valid email address or leave this field blank.";
  }

  return errors;
}

export function StepGuestDetails({
  validationErrors,
  showValidation,
}: {
  validationErrors: GuestDetailsValidation;
  showValidation: boolean;
}) {
  const { initialData, draft, updateGuestDetails } = useGuestApp();
  const [showOptional, setShowOptional] = useState(
    () =>
      Boolean(
        draft.guestEmail.trim() ||
          draft.selectedInstructorId ||
          draft.notes.trim()
      )
  );

  const nameError = showValidation ? validationErrors.nameError : undefined;
  const phoneError = showValidation ? validationErrors.phoneError : undefined;
  const emailError = showValidation ? validationErrors.emailError : undefined;

  return (
    <div className="space-y-6 veena-guest-fade">
      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Your details
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Enter your name and mobile number to reserve this slot. No student account is required.
        </p>
      </div>

      <div className="rounded-3xl bg-white border border-[#102B50]/12 p-5 sm:p-7 space-y-5">
        {/* Full Name */}
        <div className="space-y-2">
          <label
            htmlFor="guest-full-name"
            className="block text-[15px] font-bold text-[#102B50]"
          >
            Full name <span className="text-[#C84B47]" aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <User className="h-5 w-5 text-[#4E607A] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="guest-full-name"
              type="text"
              required
              autoComplete="name"
              value={draft.guestName}
              onChange={(e) => updateGuestDetails({ guestName: e.target.value })}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "guest-name-error" : undefined}
              placeholder="Enter your full name"
              className={`w-full h-[54px] rounded-2xl bg-[#F0F5FC] border pl-12 pr-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] transition focus:outline-none focus:bg-white focus:ring-3 ${
                nameError
                  ? "border-[#C84B47] focus:border-[#C84B47] focus:ring-[#C84B47]/15"
                  : "border-[#102B50]/15 focus:border-[#1E5BB8] focus:ring-[#1E5BB8]/15"
              }`}
            />
          </div>
          {nameError && (
            <p id="guest-name-error" role="alert" className="text-[14px] font-medium text-[#B83B37]">
              {nameError}
            </p>
          )}
        </div>

        {/* Mobile Number */}
        <div className="space-y-2">
          <label
            htmlFor="guest-mobile-number"
            className="block text-[15px] font-bold text-[#102B50]"
          >
            Mobile number <span className="text-[#C84B47]" aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <Phone className="h-5 w-5 text-[#4E607A] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="guest-mobile-number"
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              value={draft.guestPhone}
              onChange={(e) => updateGuestDetails({ guestPhone: e.target.value })}
              aria-invalid={Boolean(phoneError)}
              aria-describedby={phoneError ? "guest-phone-error" : "guest-phone-hint"}
              placeholder="10-digit mobile number"
              className={`w-full h-[54px] rounded-2xl bg-[#F0F5FC] border pl-12 pr-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] transition focus:outline-none focus:bg-white focus:ring-3 ${
                phoneError
                  ? "border-[#C84B47] focus:border-[#C84B47] focus:ring-[#C84B47]/15"
                  : "border-[#102B50]/15 focus:border-[#1E5BB8] focus:ring-[#1E5BB8]/15"
              }`}
            />
          </div>
          {phoneError ? (
            <p id="guest-phone-error" role="alert" className="text-[14px] font-medium text-[#B83B37]">
              {phoneError}
            </p>
          ) : (
            <p id="guest-phone-hint" className="text-[14px] text-[#4E607A]">
              Used with your booking reference to check status or complete payment later.
            </p>
          )}
        </div>

        {/* Optional Details Disclosure */}
        <div className="pt-2 border-t border-[#102B50]/10">
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            aria-expanded={showOptional}
            className="w-full min-h-[48px] flex items-center justify-between gap-2 text-left text-[15px] font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
          >
            <span>Optional preferences (Email, Instructor, Notes)</span>
            {showOptional ? (
              <ChevronUp className="h-5 w-5 shrink-0" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0" />
            )}
          </button>

          {showOptional && (
            <div className="pt-4 space-y-5">
              {/* Optional Email */}
              <div className="space-y-2">
                <label
                  htmlFor="guest-email"
                  className="block text-[15px] font-semibold text-[#102B50]"
                >
                  Email address (optional)
                </label>
                <input
                  id="guest-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={draft.guestEmail}
                  onChange={(e) => updateGuestDetails({ guestEmail: e.target.value })}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? "guest-email-error" : undefined}
                  placeholder="you@example.com"
                  className={`w-full h-[54px] rounded-2xl bg-[#F0F5FC] border px-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] transition focus:outline-none focus:bg-white focus:ring-3 ${
                    emailError
                      ? "border-[#C84B47] focus:border-[#C84B47] focus:ring-[#C84B47]/15"
                      : "border-[#102B50]/15 focus:border-[#1E5BB8] focus:ring-[#1E5BB8]/15"
                  }`}
                />
                {emailError && (
                  <p id="guest-email-error" role="alert" className="text-[14px] font-medium text-[#B83B37]">
                    {emailError}
                  </p>
                )}
              </div>

              {/* Optional Preferred Instructor */}
              {initialData.instructors.length > 0 && (
                <div className="space-y-2">
                  <label
                    htmlFor="guest-instructor"
                    className="block text-[15px] font-semibold text-[#102B50]"
                  >
                    Preferred instructor (optional)
                  </label>
                  <select
                    id="guest-instructor"
                    value={draft.selectedInstructorId}
                    onChange={(e) =>
                      updateGuestDetails({ selectedInstructorId: e.target.value })
                    }
                    className="w-full h-[54px] rounded-2xl bg-[#F0F5FC] border border-[#102B50]/15 px-4 text-[16px] text-[#102B50] focus:outline-none focus:bg-white focus:border-[#1E5BB8] focus:ring-3 focus:ring-[#1E5BB8]/15"
                  >
                    <option value="">Auto-assign available instructor</option>
                    {initialData.instructors.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.user.fullName} ({inst.vehicleCategories.join(", ").replace(/_/g, " ")})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Optional Notes */}
              <div className="space-y-2">
                <label
                  htmlFor="guest-notes"
                  className="block text-[15px] font-semibold text-[#102B50]"
                >
                  Notes for the instructor (optional)
                </label>
                <input
                  id="guest-notes"
                  type="text"
                  maxLength={300}
                  value={draft.notes}
                  onChange={(e) => updateGuestDetails({ notes: e.target.value })}
                  placeholder="Any learner licence or vehicle preference"
                  className="w-full h-[54px] rounded-2xl bg-[#F0F5FC] border border-[#102B50]/15 px-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] focus:outline-none focus:bg-white focus:border-[#1E5BB8] focus:ring-3 focus:ring-[#1E5BB8]/15"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-[#F0F5FC] border border-[#102B50]/10 px-4 py-3.5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-0.5" />
        <p className="text-[14px] text-[#4E607A] leading-relaxed">
          Permanent student accounts are issued only by the Veena Driving School office. Guest
          details are used solely for managing your practice reservation.
        </p>
      </div>
    </div>
  );
}
