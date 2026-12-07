import type { StudentProfileCardData } from "./student-profile-card";

export type AttendanceStatusValue = "PRESENT" | "LATE" | "ABSENT";
export type AttendanceVehicleCategoryValue = "TWO_WHEELER" | "LMV" | "HEAVY";

export interface AttendanceCardCorrection {
  id: string;
  reason: string;
  previousStatus: AttendanceStatusValue;
  newStatus: AttendanceStatusValue;
  previousDate: string;
  newDate: string;
  previousClassNumber: number | null;
  newClassNumber: number | null;
  previousVehicleCategory: AttendanceVehicleCategoryValue | null;
  newVehicleCategory: AttendanceVehicleCategoryValue | null;
  previousInstructorId: string;
  newInstructorId: string;
  correctedByName: string;
  correctedByRole: string;
  createdAt: string;
}

export interface AttendanceCardRecord {
  id: string;
  classNumber: number | null;
  date: string;
  dateKey: string;
  markedAt: string;
  status: AttendanceStatusValue;
  vehicleCategory: AttendanceVehicleCategoryValue | null;
  acknowledgement: string | null;
  correctionNote: string | null;
  correctedAt: string | null;
  correctedByName: string | null;
  instructor: {
    id: string;
    instructorCode: string;
    fullName: string;
  };
  markedBy: {
    id: string;
    fullName: string;
    role: string;
  };
  booking: {
    id: string;
    bookingCode: string;
    sessionType: string;
    scheduledDate: string;
    startTime: string;
    endTime: string;
    vehicleRegistrationNumber: string | null;
    vehicleMakeModel: string | null;
  } | null;
  correctionHistory: AttendanceCardCorrection[];
}

export interface AttendanceEligibleBooking {
  id: string;
  bookingCode: string;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  vehicleRegistrationNumber: string | null;
}

export interface AttendanceSummary {
  baseAllocatedClasses: number;
  additionalClasses: number;
  totalAllocatedClasses: number;
  completedClasses: number;
  remainingClasses: number;
  completionPercentage: number;
  isCourseCompleted: boolean;
  attendanceCompletedAt: string | null;
  nextClassNumber: number | null;
  hasCombinedCourse: boolean;
  categoryBreakdown: {
    twoWheeler: number;
    fourWheeler: number;
    heavy: number;
  };
}

export interface AttendanceCardPayload {
  student: {
    id: string;
    studentCode: string;
    status: string;
    approvedAt: string | null;
    fullName: string;
    avatarUrl: string | null;
    phone: string | null;
    address: string | null;
    twoWheelerTestDate: string | null;
    fourWheelerTestDate: string | null;
    drivingTestLocation: string | null;
    course: {
      id: string;
      code: string;
      name: string;
      vehicleCategory: "LMV" | "TWO_WHEELER" | "HEAVY" | "LMV_MCWG";
      durationDays: number;
      hPracticeSessions: number;
      roadPracticeSessions: number;
    } | null;
    assignedInstructor: {
      id: string;
      instructorCode: string;
      fullName: string;
    } | null;
    profileCard: StudentProfileCardData;
  };
  summary: AttendanceSummary;
  records: AttendanceCardRecord[];
  nonCreditRecords: AttendanceCardRecord[];
  todayEligibleBookings: AttendanceEligibleBooking[];
  instructors: Array<{
    id: string;
    instructorCode: string;
    fullName: string;
  }>;
  permissions: {
    canMark: boolean;
    canCorrect: boolean;
    canManageAllocation: boolean;
  };
}

export interface AttendanceCardDirectoryItem {
  id: string;
  studentCode: string;
  status: string;
  approvedAt: string | null;
  address: string | null;
  twoWheelerTestDate: string | null;
  fourWheelerTestDate: string | null;
  additionalClasses: number;
  attendanceCompletedAt: string | null;
  user: {
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
  };
  course: {
    id: string;
    code: string;
    name: string;
    vehicleCategory: string;
    hPracticeSessions: number;
    roadPracticeSessions: number;
  } | null;
  assignedInstructor: {
    id: string;
    instructorCode: string;
    user: { fullName: string };
  } | null;
  profileCard: StudentProfileCardData;
  categoryBreakdown: {
    twoWheeler: number;
    fourWheeler: number;
    heavy: number;
  };
  lastAttendanceDate: string | null;
}

export function formatAttendanceVehicleLabel(
  category: AttendanceVehicleCategoryValue | string | null | undefined
): string {
  switch (category) {
    case "TWO_WHEELER":
      return "Two Wheeler";
    case "LMV":
    case "FOUR_WHEELER":
      return "Four Wheeler";
    case "HEAVY":
      return "Heavy Vehicle";
    case "LMV_MCWG":
      return "Two & Four Wheeler";
    default:
      return "General Practice";
  }
}

export async function fetchAttendanceDirectory(params?: {
  search?: string;
  instructorId?: string;
  category?: string;
  completion?: string;
}): Promise<{
  students: AttendanceCardDirectoryItem[];
  instructors?: Array<{ id: string; instructorCode: string; fullName: string }>;
}> {
  const qs = new URLSearchParams({ view: "cards" });
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.instructorId) qs.set("instructorId", params.instructorId);
  if (params?.category) qs.set("category", params.category);
  if (params?.completion) qs.set("completion", params.completion);

  const res = await fetch(`/api/attendance?${qs.toString()}`, { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    students?: AttendanceCardDirectoryItem[];
    instructors?: Array<{ id: string; instructorCode: string; fullName: string }>;
  };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to load student attendance directory.");
  }
  return {
    students: json.students ?? [],
    instructors: json.instructors,
  };
}

export async function fetchMyAttendanceCard(): Promise<AttendanceCardPayload> {
  const res = await fetch("/api/attendance/card", { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    card?: AttendanceCardPayload;
  };
  if (!res.ok || !json.card) {
    throw new Error(json.error ?? "Unable to load your attendance card.");
  }
  return json.card;
}

export async function fetchStudentAttendanceCard(
  studentId: string
): Promise<AttendanceCardPayload> {
  const res = await fetch(`/api/attendance/card/${encodeURIComponent(studentId)}`, {
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    card?: AttendanceCardPayload;
  };
  if (!res.ok || !json.card) {
    throw new Error(json.error ?? "Unable to load student attendance card.");
  }
  return json.card;
}

export async function markAttendanceRecord(payload: {
  bookingId?: string;
  studentId: string;
  instructorId?: string;
  classNumber?: number;
  vehicleCategory?: AttendanceVehicleCategoryValue;
  date: string;
  status: AttendanceStatusValue;
  acknowledgement?: string;
}): Promise<{ record: unknown; card: AttendanceCardPayload | null }> {
  const res = await fetch("/api/attendance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    record?: unknown;
    card?: AttendanceCardPayload;
  };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to mark attendance.");
  }
  return { record: json.record, card: json.card ?? null };
}

export async function correctAttendanceRecord(payload: {
  id: string;
  status: AttendanceStatusValue;
  correctionNote: string;
  date?: string;
  vehicleCategory?: AttendanceVehicleCategoryValue | null;
  instructorId?: string;
  acknowledgement?: string | null;
}): Promise<{ record: unknown; card: AttendanceCardPayload | null }> {
  const res = await fetch("/api/attendance", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    record?: unknown;
    card?: AttendanceCardPayload;
  };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to correct attendance.");
  }
  return { record: json.record, card: json.card ?? null };
}

export async function updateStudentAdditionalClasses(payload: {
  studentId: string;
  additionalClasses: number;
  reason: string;
}): Promise<AttendanceCardPayload> {
  const res = await fetch("/api/attendance/allocation", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    card?: AttendanceCardPayload;
  };
  if (!res.ok || !json.card) {
    throw new Error(json.error ?? "Unable to update allocated classes.");
  }
  return json.card;
}
