export type StudentVehiclePillCategory = "TWO_WHEELER" | "FOUR_WHEELER" | "HEAVY";

export interface DrivingTestDateEntry {
  category?: "TWO_WHEELER" | "FOUR_WHEELER";
  date: string;
}

export interface StudentProfileCardData {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  location: string | null;
  vehicleCategories: StudentVehiclePillCategory[];
  completedClasses: number;
  remainingClasses: number;
  totalAllocatedClasses: number;
  completionPercentage: number;
  drivingTestDate: string | null;
  drivingTestDates?: DrivingTestDateEntry[];
}

export interface StudentProfileCardBookingInput {
  sessionType: string;
  scheduledDate: string | Date;
  status: string;
  dailyStatus?: string | null;
}

export interface StudentProfileCardCourseInput {
  vehicleCategory?: string | null;
  hPracticeSessions?: number | null;
  roadPracticeSessions?: number | null;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function deriveVehicleCategories(
  vehicleCategory?: string | null
): StudentVehiclePillCategory[] {
  switch (vehicleCategory) {
    case "TWO_WHEELER":
      return ["TWO_WHEELER"];
    case "LMV":
      return ["FOUR_WHEELER"];
    case "LMV_MCWG":
      return ["TWO_WHEELER", "FOUR_WHEELER"];
    case "HEAVY":
      return ["HEAVY"];
    default:
      return [];
  }
}

export function deriveInstructorVehicleCategories(
  categories?: string[] | null
): StudentVehiclePillCategory[] {
  if (!categories || categories.length === 0) return [];
  const found = new Set<StudentVehiclePillCategory>();

  for (const raw of categories) {
    const normalized = raw.trim().toUpperCase();
    if (normalized === "TWO_WHEELER" || normalized === "MCWG") {
      found.add("TWO_WHEELER");
    } else if (normalized === "LMV" || normalized === "FOUR_WHEELER") {
      found.add("FOUR_WHEELER");
    } else if (normalized === "LMV_MCWG") {
      found.add("TWO_WHEELER");
      found.add("FOUR_WHEELER");
    } else if (normalized === "HEAVY") {
      found.add("HEAVY");
    }
  }

  const order: StudentVehiclePillCategory[] = ["TWO_WHEELER", "FOUR_WHEELER", "HEAVY"];
  return order.filter((cat) => found.has(cat));
}

export function isCompletedTrainingClass(
  booking: StudentProfileCardBookingInput
): boolean {
  return (
    booking.status === "COMPLETED" &&
    booking.dailyStatus !== "POSTPONED" &&
    booking.dailyStatus !== "WAITING" &&
    booking.sessionType !== "MOCK_TEST"
  );
}

export function buildOfficialDrivingTestEntries(input: {
  twoWheelerTestDate?: string | Date | null;
  fourWheelerTestDate?: string | Date | null;
}): DrivingTestDateEntry[] {
  const entries: Array<{ category: "TWO_WHEELER" | "FOUR_WHEELER"; date: string; time: number }> = [];

  const addIfValid = (
    category: "TWO_WHEELER" | "FOUR_WHEELER",
    raw?: string | Date | null
  ) => {
    if (!raw) return;
    const d = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(d.getTime())) return;
    entries.push({ category, date: d.toISOString(), time: d.getTime() });
  };

  addIfValid("TWO_WHEELER", input.twoWheelerTestDate);
  addIfValid("FOUR_WHEELER", input.fourWheelerTestDate);

  return entries
    .sort((a, b) => a.time - b.time)
    .map(({ category, date }) => ({ category, date }));
}

// Legacy helper retained only for backwards compatibility if ever explicitly requested;
// official driving test dates must NOT be derived from MOCK_TEST bookings.
export function extractDrivingTestDate(
  _bookings: StudentProfileCardBookingInput[]
): string | null {
  void _bookings;
  return null;
}

export function buildStudentProfileCardData(input: {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  address?: string | null;
  course?: StudentProfileCardCourseInput | null;
  bookings?: StudentProfileCardBookingInput[];
  additionalClasses?: number | null;
  completedAttendanceCount?: number | null;
  twoWheelerTestDate?: string | Date | null;
  fourWheelerTestDate?: string | Date | null;
}): StudentProfileCardData {
  const bookings = input.bookings ?? [];
  const totalAllocatedClasses = Math.max(
    0,
    (input.course?.hPracticeSessions ?? 0) +
      (input.course?.roadPracticeSessions ?? 0) +
      Math.max(0, input.additionalClasses ?? 0)
  );
  const completedClasses =
    typeof input.completedAttendanceCount === "number"
      ? Math.max(0, input.completedAttendanceCount)
      : bookings.filter(isCompletedTrainingClass).length;
  const remainingClasses = Math.max(0, totalAllocatedClasses - completedClasses);
  const completionPercentage =
    totalAllocatedClasses > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((completedClasses / totalAllocatedClasses) * 100))
        )
      : 0;

  const drivingTestDates = buildOfficialDrivingTestEntries({
    twoWheelerTestDate: input.twoWheelerTestDate,
    fourWheelerTestDate: input.fourWheelerTestDate,
  });

  return {
    id: input.id,
    fullName: input.fullName.trim() || "Student",
    avatarUrl: input.avatarUrl?.trim() || null,
    location: input.address?.trim() || null,
    vehicleCategories: deriveVehicleCategories(input.course?.vehicleCategory),
    completedClasses,
    remainingClasses,
    totalAllocatedClasses,
    completionPercentage,
    drivingTestDate: drivingTestDates[0]?.date ?? null,
    drivingTestDates,
  };
}

export function formatDrivingTestDate(
  iso: string | null | undefined
): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;

  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const [y, m, day] = formatted.split("-");
  const month = MONTH_NAMES[Number(m) - 1] ?? m;
  return `${day} ${month} ${y}`;
}

export function formatStatCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safe > 0 && safe < 10) {
    return `0${safe}`;
  }
  return String(safe);
}

const CLOUDINARY_UPLOAD_RE =
  /^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/(v\d+\/.*)$/;

export function getOptimizedAvatarUrl(url?: string | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;

  const match = trimmed.match(CLOUDINARY_UPLOAD_RE);
  if (match) {
    return `https://res.cloudinary.com/${match[1]}/image/upload/f_auto,q_auto,c_fill,g_face,w_320,h_320/${match[2]}`;
  }

  return trimmed;
}
