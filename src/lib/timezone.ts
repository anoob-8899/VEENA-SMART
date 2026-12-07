export const IST_TIMEZONE = "Asia/Kolkata";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_READABLE_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_TIMESTAMP_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;
const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidCalendarDateKey(dateKey: string): boolean {
  const match = DATE_KEY_RE.exec(dateKey.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

export function isValidMonthKey(monthKey: string): boolean {
  const match = MONTH_KEY_RE.exec(monthKey.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 2020 && year <= 2100 && month >= 1 && month <= 12;
}

export function isValidTimeHHMM(hhmm: string): boolean {
  return TIME_HHMM_RE.test(hhmm.trim());
}

export function timeToMinutes(hhmm: string): number {
  const match = TIME_HHMM_RE.exec(hhmm.trim());
  if (!match) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  const start1 = timeToMinutes(s1);
  const end1 = timeToMinutes(e1);
  const start2 = timeToMinutes(s2);
  const end2 = timeToMinutes(e2);
  if (!Number.isFinite(start1) || !Number.isFinite(end1) || !Number.isFinite(start2) || !Number.isFinite(end2)) {
    return false;
  }
  return start1 < end2 && start2 < end1;
}

export function getIstNowMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return (h % 24) * 60 + m;
}

export function getIstDateKey(value?: Date | string | null): string {
  if (!value) {
    return IST_DATE_FORMATTER.format(new Date());
  }
  if (typeof value === "string" && isValidCalendarDateKey(value)) {
    return value.trim();
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return IST_DATE_FORMATTER.format(new Date());
  }
  return IST_DATE_FORMATTER.format(d);
}

export function addIstCalendarDays(dateKey: string, days: number): string {
  const baseKey = isValidCalendarDateKey(dateKey) ? dateKey.trim() : getIstDateKey();
  const [y, m, d] = baseKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function parseIstDate(dateKey: string): Date | null {
  const trimmed = dateKey.trim();
  if (DATE_KEY_RE.test(trimmed)) {
    if (!isValidCalendarDateKey(trimmed)) return null;
    const d = new Date(`${trimmed}T00:00:00.000+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const key = getIstDateKey(parsed);
  return new Date(`${key}T00:00:00.000+05:30`);
}

export function getIstDayBounds(dateKey?: string): {
  dateKey: string;
  startUtc: Date;
  endUtc: Date;
} {
  const resolvedKey = getIstDateKey(dateKey ?? null);
  const startUtc = new Date(`${resolvedKey}T00:00:00.000+05:30`);
  const endUtc = new Date(startUtc.getTime() + 86_400_000);
  return { dateKey: resolvedKey, startUtc, endUtc };
}

export function diffIstCalendarDays(
  target: Date | string,
  baseDateKey?: string
): number {
  const targetKey = getIstDateKey(target);
  const baseKey = getIstDateKey(baseDateKey ?? null);
  const targetStart = new Date(`${targetKey}T00:00:00.000+05:30`);
  const baseStart = new Date(`${baseKey}T00:00:00.000+05:30`);
  return Math.round((targetStart.getTime() - baseStart.getTime()) / 86_400_000);
}

export function formatTime12h(hhmm: string): string {
  const parts = hhmm.split(":");
  if (parts.length < 2) return hhmm;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function formatIstTimestampTime(
  iso: string | Date | null | undefined
): string | null {
  if (!iso) return null;
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return IST_TIMESTAMP_TIME_FORMATTER.format(d).toUpperCase();
}

export function formatIstReadableDate(dateOrKey: string | Date): string {
  const d =
    typeof dateOrKey === "string" && DATE_KEY_RE.test(dateOrKey.trim())
      ? new Date(`${dateOrKey.trim()}T00:00:00.000+05:30`)
      : dateOrKey instanceof Date
        ? dateOrKey
        : new Date(dateOrKey);
  if (Number.isNaN(d.getTime())) return String(dateOrKey);
  return IST_READABLE_DATE_FORMATTER.format(d);
}

export function formatIstShortDate(dateOrKey: string | Date): string {
  const d =
    typeof dateOrKey === "string" && DATE_KEY_RE.test(dateOrKey.trim())
      ? new Date(`${dateOrKey.trim()}T00:00:00.000+05:30`)
      : dateOrKey instanceof Date
        ? dateOrKey
        : new Date(dateOrKey);
  if (Number.isNaN(d.getTime())) return String(dateOrKey);
  return IST_SHORT_DATE_FORMATTER.format(d);
}
