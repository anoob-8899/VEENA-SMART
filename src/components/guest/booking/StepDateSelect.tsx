"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, AlertCircle } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import { GuestCalendar } from "../GuestCalendar";
import type { GuestMonthDaySummary, GuestSlotsPayload } from "@/lib/guest-types";
import { formatIstReadableDate } from "@/lib/timezone";

export function StepDateSelect() {
  const { initialData, draft, selectDate } = useGuestApp();
  const sessionType = draft.sessionType ?? "H_PRACTICE";
  const todayKey = initialData.todayKey;

  const [activeMonth, setActiveMonth] = useState<string>(() =>
    draft.selectedDate ? draft.selectedDate.slice(0, 7) : todayKey.slice(0, 7)
  );
  const [monthAvailability, setMonthAvailability] = useState<
    Record<string, GuestMonthDaySummary>
  >({});
  const [loadingMonth, setLoadingMonth] = useState(true);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/guest/slots?month=${encodeURIComponent(activeMonth)}&scope=month`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as GuestSlotsPayload & { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Unable to check month availability.");
        return json;
      })
      .then((json) => {
        if (json.monthAvailability) {
          setMonthAvailability(json.monthAvailability);
        }
        setMonthError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setMonthError(err instanceof Error ? err.message : "Unable to load calendar.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingMonth(false);
        }
      });

    return () => controller.abort();
  }, [activeMonth, reloadTick]);

  function handleMonthChange(nextMonth: string) {
    setLoadingMonth(true);
    setMonthError(null);
    setActiveMonth(nextMonth);
  }

  const trackLabel =
    sessionType === "H_PRACTICE"
      ? "H Practice Track (Four-wheeler)"
      : "Road Practice (On-road)";

  return (
    <div className="space-y-5 veena-guest-fade">
      {/* Compact Selected Track Summary */}
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[14px] font-semibold border border-[#1E5BB8]/20">
        <span>Track: {trackLabel}</span>
      </div>

      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Choose your date
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Tap an available date on the calendar, then press Continue.
        </p>
      </div>

      {monthError && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-[15px] text-[#9E2E2B]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{monthError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoadingMonth(true);
              setMonthError(null);
              setReloadTick((n) => n + 1);
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-red-200 text-[14px] font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      <GuestCalendar
        activeMonth={activeMonth}
        todayKey={todayKey}
        selectedDate={draft.selectedDate}
        sessionType={sessionType}
        monthAvailability={monthAvailability}
        loadingMonth={loadingMonth}
        onSelectDate={selectDate}
        onMonthChange={handleMonthChange}
      />

      {draft.selectedDate ? (
        <div className="rounded-2xl bg-[#E6F0FD]/75 border border-[#1E5BB8]/25 px-5 py-4 flex items-center gap-3">
          <CalendarCheck className="h-5 w-5 text-[#1E5BB8] shrink-0" />
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1E5BB8]">
              Selected date
            </p>
            <p className="text-[17px] font-bold text-[#102B50]">
              {formatIstReadableDate(draft.selectedDate)}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-[15px] text-[#4E607A] text-center py-1">
          Select a date above to enable Continue.
        </p>
      )}
    </div>
  );
}
