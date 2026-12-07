"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { GuestMonthDaySummary, GuestSessionType } from "@/lib/guest-types";
import { formatIstReadableDate } from "@/lib/timezone";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function addMonths(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthHeading(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function GuestCalendar({
  activeMonth,
  todayKey,
  selectedDate,
  sessionType,
  monthAvailability,
  loadingMonth,
  onSelectDate,
  onMonthChange,
}: {
  activeMonth: string;
  todayKey: string;
  selectedDate: string | null;
  sessionType: GuestSessionType;
  monthAvailability: Record<string, GuestMonthDaySummary>;
  loadingMonth: boolean;
  onSelectDate: (dateKey: string) => void;
  onMonthChange: (nextYearMonth: string) => void;
}) {
  const minMonth = todayKey.slice(0, 7);
  const maxMonth = addMonths(minMonth, 5);
  const canPrev = activeMonth > minMonth;
  const canNext = activeMonth < maxMonth;

  const [year, month] = activeMonth.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: Array<string | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }

  return (
    <div className="rounded-3xl bg-white border border-[#102B50]/12 p-4 sm:p-6 space-y-5">
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => canPrev && onMonthChange(addMonths(activeMonth, -1))}
          disabled={!canPrev}
          aria-label="Previous month"
          className="h-12 w-12 rounded-2xl bg-[#F0F5FC] border border-[#102B50]/10 flex items-center justify-center text-[#102B50] hover:bg-[#E6F0FD] disabled:opacity-35 disabled:cursor-not-allowed transition"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h3 className="text-[19px] sm:text-[20px] font-bold text-[#102B50]">
            {formatMonthHeading(activeMonth)}
          </h3>
          {loadingMonth && (
            <p className="text-[12px] text-[#4E607A]">Checking availability...</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => canNext && onMonthChange(addMonths(activeMonth, 1))}
          disabled={!canNext}
          aria-label="Next month"
          className="h-12 w-12 rounded-2xl bg-[#F0F5FC] border border-[#102B50]/10 flex items-center justify-center text-[#102B50] hover:bg-[#E6F0FD] disabled:opacity-35 disabled:cursor-not-allowed transition"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1 text-center" aria-hidden="true">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Date Grid */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="grid" aria-label={formatMonthHeading(activeMonth)}>
        {cells.map((dateKey, idx) => {
          if (!dateKey) {
            return <div key={`empty-${idx}`} className="min-h-[48px]" aria-hidden="true" />;
          }

          const dayNum = Number(dateKey.slice(8, 10));
          const isPastDate = dateKey < todayKey;
          const isToday = dateKey === todayKey;
          const isSelected = dateKey === selectedDate;
          const summary = monthAvailability[dateKey];

          const noFutureSlots = summary ? summary.totalFutureSlots === 0 : false;
          const roadFull =
            sessionType === "ROAD_PRACTICE" && summary ? summary.roadOpenSlots === 0 : false;
          const hQueueOnly =
            sessionType === "H_PRACTICE" &&
            summary &&
            summary.hOpenSlots === 0 &&
            summary.hQueueSlots > 0;

          const disabled = isPastDate || noFutureSlots || roadFull;
          const hasOpenSlots =
            !disabled &&
            (summary
              ? sessionType === "H_PRACTICE"
                ? summary.hOpenSlots > 0
                : summary.roadOpenSlots > 0
              : true);

          const readable = formatIstReadableDate(dateKey);
          const statusDesc = isPastDate
            ? "past date, unavailable"
            : disabled
              ? "no slots available"
              : hQueueOnly
                ? "queue open"
                : "slots available";

          return (
            <button
              key={dateKey}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(dateKey)}
              aria-pressed={isSelected}
              aria-label={`${readable}, ${statusDesc}${isSelected ? ", selected" : ""}`}
              data-testid={`guest-calendar-day-${dateKey}`}
              className={`relative min-h-[50px] sm:min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[16px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5BB8] ${
                isSelected
                  ? "bg-[#1E5BB8] text-white font-bold shadow-[0_3px_10px_rgba(30,91,184,0.28)]"
                  : disabled
                    ? "bg-[#F6F8FB] text-[#7C8CA3]/65 line-through cursor-not-allowed"
                    : isToday
                      ? "bg-[#E6F0FD] text-[#102B50] font-bold border-2 border-[#1E5BB8]/45 hover:border-[#1E5BB8]"
                      : "bg-[#F0F5FC]/70 text-[#102B50] font-semibold border border-[#102B50]/8 hover:bg-[#E6F0FD] hover:border-[#1E5BB8]/35"
              }`}
            >
              <span className="leading-none">{dayNum}</span>
              {!disabled && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isSelected
                      ? "bg-white"
                      : hQueueOnly
                        ? "bg-[#C48A20]"
                        : hasOpenSlots
                          ? "bg-[#1E5BB8]"
                          : "bg-transparent"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Accessible Legend */}
      <div className="pt-3 border-t border-[#102B50]/8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#4E607A]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1E5BB8]" aria-hidden="true" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-3.5 w-3.5 rounded bg-[#E6F0FD] border border-[#1E5BB8]/50"
            aria-hidden="true"
          />
          Today
        </span>
        {sessionType === "H_PRACTICE" && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#C48A20]" aria-hidden="true" />
            Queue open
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="text-[#7C8CA3] line-through font-medium" aria-hidden="true">
            12
          </span>
          Unavailable
        </span>
      </div>
    </div>
  );
}
