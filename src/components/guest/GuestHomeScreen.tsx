"use client";

import { ArrowRight, Calendar, ChevronRight, Headset, Phone } from "lucide-react";
import { useGuestApp } from "./GuestAppContext";
import { EightTrackIcon, HTrackIcon, RoadTrackIcon } from "./GuestTrackIcons";
import { normalizeContactPhone } from "@/lib/portal/phone";

export function GuestHomeScreen() {
  const {
    initialData,
    draft,
    bookingStep,
    setTab,
    selectTrack,
    goToBookingStep,
    openProfileView,
  } = useGuestApp();

  const hPracticeInfo = initialData.practiceTypes.find((p) => p.sessionType === "H_PRACTICE");
  const roadPracticeInfo = initialData.practiceTypes.find(
    (p) => p.sessionType === "ROAD_PRACTICE"
  );
  const hDuration = hPracticeInfo?.defaultDurationMinutes ?? 45;
  const roadDuration = roadPracticeInfo?.defaultDurationMinutes ?? 60;

  const hasResumableDraft =
    !draft.createdBooking &&
    draft.sessionType !== null &&
    bookingStep > 1 &&
    bookingStep <= 5;

  function handlePrimaryBook() {
    if (hasResumableDraft) {
      setTab("book");
      return;
    }
    goToBookingStep(1);
  }

  function handleQuickSelectTrack(track: "H_PRACTICE" | "ROAD_PRACTICE") {
    selectTrack(track);
    goToBookingStep(1);
  }

  const contactPhone = normalizeContactPhone(initialData.schoolContact.phone);

  return (
    <div className="space-y-8 veena-guest-fade">
      {/* Editorial Welcome Section — Typography Driven */}
      <section className="space-y-3 pt-1">
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#1E5BB8]">
          Veena Driving School • Guest Mode
        </p>
        <h1 className="text-[32px] sm:text-[38px] md:text-[42px] font-bold tracking-tight leading-[1.14] text-[#102B50]">
          Your journey starts here.
        </h1>
        <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#4E607A] max-w-xl">
          Build your confidence behind the wheel, one practice session at a time.
        </p>
      </section>

      {/* Primary Booking Card */}
      <section aria-label="Book a practice session">
        <div className="rounded-3xl bg-white border border-[#1E5BB8]/20 p-6 sm:p-8 shadow-[0_2px_14px_rgba(16,43,80,0.05)] space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="h-13 w-13 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
              <Calendar className="h-6 w-6" />
            </div>
            {hasResumableDraft && (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-[13px] font-semibold border border-[#1E5BB8]/20">
                Draft in progress • Step {bookingStep}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#102B50]">
              Book a practice session
            </h2>
            <p className="text-[16px] leading-[1.6] text-[#4E607A] max-w-xl">
              Choose your practice track, pick a date and open time slot, and reserve your session
              without creating an account.
            </p>
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              onClick={handlePrimaryBook}
              data-testid="guest-home-book-now"
              className="w-full sm:w-auto min-h-[54px] px-7 py-3.5 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] active:scale-[0.99] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2.5 transition shadow-[0_4px_14px_rgba(30,91,184,0.22)]"
            >
              <span>{hasResumableDraft ? "Continue booking" : "Book now"}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </section>

      {/* Practice Track Section */}
      <section className="space-y-4" aria-labelledby="guest-tracks-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="guest-tracks-heading"
            className="text-[19px] sm:text-[21px] font-bold tracking-tight text-[#102B50]"
          >
            Practice tracks
          </h2>
          <span className="text-[14px] text-[#4E607A]">Live schedule &amp; guidance</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* H Practice Track — Four-wheeler */}
          <button
            type="button"
            onClick={() => handleQuickSelectTrack("H_PRACTICE")}
            className="group text-left rounded-2xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/45 p-5 transition flex items-start gap-4 min-h-[112px]"
          >
            <HTrackIcon className="h-12 w-12 text-[#1E5BB8] shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#102B50] group-hover:text-[#1E5BB8] transition-colors">
                    H Practice Track
                  </h3>
                  <p className="text-[15px] text-[#4E607A]">Four-wheeler</p>
                </div>
                <ChevronRight className="h-5 w-5 text-[#4E607A] shrink-0 mt-0.5" />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[13px] font-semibold">
                  ₹{initialData.fees.H_PRACTICE} • {hDuration} min
                </span>
                <span className="text-[13px] font-medium text-[#4E607A]">
                  Book online
                </span>
              </div>
            </div>
          </button>

          {/* 8 Practice Track — Two-wheeler (Honest office-scheduled presentation) */}
          <button
            type="button"
            onClick={() => openProfileView("assistance")}
            className="group text-left rounded-2xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/45 p-5 transition flex items-start gap-4 min-h-[112px]"
          >
            <EightTrackIcon className="h-12 w-12 text-[#102B50] shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#102B50] group-hover:text-[#1E5BB8] transition-colors">
                    8 Practice Track
                  </h3>
                  <p className="text-[15px] text-[#4E607A]">Two-wheeler</p>
                </div>
                <ChevronRight className="h-5 w-5 text-[#4E607A] shrink-0 mt-0.5" />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0F5FC] text-[#102B50] text-[13px] font-semibold border border-[#102B50]/10">
                  Office scheduling
                </span>
                <span className="text-[13px] font-medium text-[#4E607A]">
                  View track &amp; course info
                </span>
              </div>
            </div>
          </button>

          {/* Road Practice — Four-wheeler / On-road */}
          <button
            type="button"
            onClick={() => handleQuickSelectTrack("ROAD_PRACTICE")}
            className="group text-left rounded-2xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/45 p-5 transition flex items-start gap-4 min-h-[112px] md:col-span-2"
          >
            <RoadTrackIcon className="h-12 w-12 text-[#1E5BB8] shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#102B50] group-hover:text-[#1E5BB8] transition-colors">
                    Road Practice
                  </h3>
                  <p className="text-[15px] text-[#4E607A]">
                    On-road driving around Changanassery with instructor
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-[#4E607A] shrink-0 mt-0.5" />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[13px] font-semibold">
                  ₹{initialData.fees.ROAD_PRACTICE} • {roadDuration} min
                </span>
                <span className="text-[13px] font-medium text-[#4E607A]">
                  Book online
                </span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Assistance Section */}
      <section aria-label="Assistance">
        <div className="rounded-2xl bg-white border border-[#102B50]/12 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center shrink-0">
              <Headset className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[18px] font-bold text-[#102B50]">Need assistance?</h2>
              <p className="text-[15px] text-[#4E607A] leading-relaxed">
                Reach our Changanassery office for help with practice tracks, timings, or course
                enrollment.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {contactPhone && (
              <a
                href={contactPhone.telHref}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#102B50] transition no-underline"
              >
                <Phone className="h-4 w-4" />
                <span>Call Office</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => openProfileView("contact")}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F0F5FC] hover:bg-[#E6F0FD] border border-[#102B50]/12 text-[#102B50] text-[15px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <span>Contact office</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
