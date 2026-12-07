"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Calendar, Check, Clock, Users } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import type { GuestSlotItem, GuestSlotsPayload } from "@/lib/guest-types";
import { formatIstReadableDate, formatTime12h } from "@/lib/timezone";

type PeriodKey = "morning" | "afternoon" | "evening";

function getPeriod(startTime: string): PeriodKey {
  const hour = Number(startTime.split(":")[0] ?? "0");
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

const PERIOD_LABELS: Record<PeriodKey, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

export function StepSlotSelect() {
  const { draft, selectSlot, goToBookingStep } = useGuestApp();
  const sessionType = draft.sessionType ?? "H_PRACTICE";
  const selectedDate = draft.selectedDate;

  const [slotsData, setSlotsData] = useState<GuestSlotsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [staleNotice, setStaleNotice] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!selectedDate) return;
    const controller = new AbortController();

    fetch(`/api/guest/slots?date=${encodeURIComponent(selectedDate)}&scope=day`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as GuestSlotsPayload & { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Unable to load time slots.");
        return json;
      })
      .then((json) => {
        setSlotsData(json);
        setError(null);
        if (draft.selectedSlot) {
          const matching = json.slots.find(
            (s) =>
              s.startTime === draft.selectedSlot?.startTime &&
              s.endTime === draft.selectedSlot?.endTime
          );
          const nowUnavailable =
            !matching ||
            matching.isPast ||
            (sessionType === "ROAD_PRACTICE" && matching.roadPractice.occupied);
          if (nowUnavailable) {
            selectSlot(null, "");
            setStaleNotice(
              "Your previously selected time slot is no longer available. Please pick another slot."
            );
          }
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load time slots.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedDate, reloadTick, sessionType, draft.selectedSlot, selectSlot]);

  const trackLabel =
    sessionType === "H_PRACTICE" ? "H Practice Track" : "Road Practice";

  const slots = slotsData?.slots ?? [];

  const selectableCount = slots.filter((slot) => {
    if (slot.isPast) return false;
    if (sessionType === "H_PRACTICE") return true;
    return !slot.roadPractice.occupied;
  }).length;

  const grouped: Record<PeriodKey, GuestSlotItem[]> = {
    morning: [],
    afternoon: [],
    evening: [],
  };
  for (const s of slots) {
    grouped[getPeriod(s.startTime)].push(s);
  }

  return (
    <div className="space-y-5 veena-guest-fade">
      {/* Compact Track + Date Summary */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[14px] font-semibold border border-[#1E5BB8]/20">
          {trackLabel}
        </span>
        {selectedDate && (
          <button
            type="button"
            onClick={() => goToBookingStep(2)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#102B50] text-[14px] font-semibold border border-[#102B50]/12 hover:border-[#1E5BB8]/40 transition"
          >
            <Calendar className="h-3.5 w-3.5 text-[#1E5BB8]" />
            <span>{formatIstReadableDate(selectedDate)}</span>
            <span className="text-[#1E5BB8] text-[13px] ml-0.5">Change</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Choose your time
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Select an available time slot below, then press Continue.
        </p>
      </div>

      {staleNotice && (
        <div
          role="status"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-[14px] font-medium text-[#9B6B16]"
        >
          {staleNotice}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading available time slots">
          <div className="h-20 rounded-2xl bg-white border border-[#102B50]/10 animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-[#102B50]/10 animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-[#102B50]/10 animate-pulse" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl bg-white border border-red-200 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-6 w-6 text-[#C84B47] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[17px] font-bold text-[#102B50]">
                Unable to load time slots
              </h2>
              <p className="text-[15px] text-[#4E607A] mt-1">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadTick((n) => n + 1);
              }}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => goToBookingStep(2)}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F0F5FC] text-[#102B50] text-[15px] font-semibold border border-[#102B50]/12"
            >
              Change date
            </button>
          </div>
        </div>
      ) : selectableCount === 0 ? (
        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-7 text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center mx-auto">
            <Clock className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[19px] font-bold text-[#102B50]">
              No slots available on this date
            </h2>
            <p className="text-[15px] text-[#4E607A] max-w-md mx-auto">
              All practice slots for {selectedDate ? formatIstReadableDate(selectedDate) : "this day"} have passed or are fully booked. Please select another date.
            </p>
          </div>
          <button
            type="button"
            onClick={() => goToBookingStep(2)}
            className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#1E5BB8] text-white text-[16px] font-semibold inline-flex items-center justify-center"
          >
            Choose another date
          </button>
        </div>
      ) : (
        <div className="space-y-6" role="radiogroup" aria-label="Available practice time slots">
          {(["morning", "afternoon", "evening"] as PeriodKey[]).map((period) => {
            const groupSlots = grouped[period];
            if (groupSlots.length === 0) return null;

            return (
              <div key={period} className="space-y-3">
                <h2 className="text-[15px] font-bold uppercase tracking-wider text-[#4E607A]">
                  {PERIOD_LABELS[period]}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {groupSlots.map((slot) => {
                    const info =
                      sessionType === "H_PRACTICE" ? slot.hPractice : slot.roadPractice;
                    const isSelected =
                      !draft.selectedPracticeSessionId &&
                      draft.selectedSlot?.startTime === slot.startTime &&
                      draft.selectedSlot?.endTime === slot.endTime;

                    const isUnavailable = slot.isPast;
                    const isFullyBookedRoad =
                      !isUnavailable && sessionType === "ROAD_PRACTICE" && info.occupied;
                    const isQueueOpenH =
                      !isUnavailable && sessionType === "H_PRACTICE" && info.occupied;
                    const disabled = isUnavailable || isFullyBookedRoad;

                    let statusLabel = `${info.availableSpots} of ${info.capacity} open`;
                    let statusBadgeClass =
                      "bg-[#E6F0FD] text-[#102B50] border-[#1E5BB8]/20";

                    if (isSelected) {
                      statusLabel = "Selected";
                      statusBadgeClass = "bg-[#1E5BB8] text-white border-[#1E5BB8]";
                    } else if (isUnavailable) {
                      statusLabel = "Unavailable";
                      statusBadgeClass = "bg-slate-100 text-slate-600 border-slate-200";
                    } else if (isFullyBookedRoad) {
                      statusLabel = "Fully booked";
                      statusBadgeClass = "bg-red-50 text-[#9E2E2B] border-red-200";
                    } else if (isQueueOpenH) {
                      statusLabel = `Fully booked • Queue #${slot.hPractice.waitingCount + 1}`;
                      statusBadgeClass = "bg-amber-50 text-[#9B6B16] border-amber-200";
                    }

                    const startLabel = formatTime12h(slot.startTime);
                    const endLabel = formatTime12h(slot.endTime);

                    return (
                      <button
                        key={`${slot.startTime}-${slot.endTime}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={disabled}
                        onClick={() => {
                          setStaleNotice(null);
                          selectSlot({ startTime: slot.startTime, endTime: slot.endTime }, "");
                        }}
                        data-testid={`guest-slot-${slot.startTime}`}
                        className={`w-full min-h-[82px] text-left rounded-2xl p-4 transition flex flex-col justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5BB8] ${
                          isSelected
                            ? "bg-[#E6F0FD]/80 border-2 border-[#1E5BB8] shadow-[0_3px_12px_rgba(30,91,184,0.12)]"
                            : disabled
                              ? "bg-[#F6F8FB] border border-[#102B50]/10 text-[#7C8CA3] cursor-not-allowed opacity-70"
                              : "bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/45"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="inline-flex items-center gap-2 text-[17px] font-bold text-[#102B50]">
                            <Clock
                              className={`h-4 w-4 shrink-0 ${
                                disabled ? "text-[#7C8CA3]" : "text-[#1E5BB8]"
                              }`}
                            />
                            <span>
                              {startLabel} – {endLabel}
                            </span>
                          </span>

                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="h-6 w-6 rounded-full bg-[#1E5BB8] text-white flex items-center justify-center shrink-0"
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 w-full flex-wrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[13px] font-semibold border ${statusBadgeClass}`}
                          >
                            {statusLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[13px] text-[#4E607A]">
                            <Users className="h-3.5 w-3.5" />
                            <span>
                              {info.bookedCount}/{info.capacity} booked
                            </span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
