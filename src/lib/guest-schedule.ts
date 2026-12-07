import { addIstCalendarDays, getIstDateKey } from "./timezone";

export const STANDARD_SLOTS = [
  { startTime: "07:00", endTime: "07:45" },
  { startTime: "08:00", endTime: "08:45" },
  { startTime: "09:00", endTime: "09:45" },
  { startTime: "10:00", endTime: "10:45" },
  { startTime: "15:00", endTime: "15:45" },
  { startTime: "16:00", endTime: "16:45" },
  { startTime: "17:00", endTime: "17:45" },
] as const;

export const MAX_GUEST_BOOKING_ADVANCE_DAYS = 180;

export const DEFAULT_GUEST_HOLD_MINUTES = 30;
export const MIN_GUEST_HOLD_MINUTES = 15;
export const MAX_GUEST_HOLD_MINUTES = 1440;

export const DEFAULT_H_PRACTICE_FEE = 500;
export const DEFAULT_ROAD_PRACTICE_FEE = 600;

export function isStandardSlot(startTime: string, endTime: string): boolean {
  const start = startTime.trim();
  const end = endTime.trim();
  return STANDARD_SLOTS.some((s) => s.startTime === start && s.endTime === end);
}

export function getMaxGuestBookingDateKey(todayKey?: string): string {
  const resolvedToday = todayKey ?? getIstDateKey();
  return addIstCalendarDays(resolvedToday, MAX_GUEST_BOOKING_ADVANCE_DAYS);
}

export function isWithinGuestBookingWindow(dateKey: string, todayKey?: string): boolean {
  const resolvedToday = todayKey ?? getIstDateKey();
  const maxDateKey = getMaxGuestBookingDateKey(resolvedToday);
  return dateKey >= resolvedToday && dateKey <= maxDateKey;
}

export function parseGuestHoldMinutes(raw?: string | null): number {
  const num = Number(raw ?? "");
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return DEFAULT_GUEST_HOLD_MINUTES;
  }
  return Math.min(MAX_GUEST_HOLD_MINUTES, Math.max(MIN_GUEST_HOLD_MINUTES, num));
}

export function getAuthoritativePracticeFee(
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE",
  settingValue?: string | null
): number {
  const fallback =
    sessionType === "H_PRACTICE" ? DEFAULT_H_PRACTICE_FEE : DEFAULT_ROAD_PRACTICE_FEE;
  const parsed = Number(settingValue ?? "");
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 100) {
    return fallback;
  }
  return parsed;
}
