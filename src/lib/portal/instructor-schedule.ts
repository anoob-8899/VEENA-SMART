import type { StudentProfileCardData, StudentVehiclePillCategory } from "./student-profile-card";

export type InstructorActivityTypeValue =
  | "FOUR_WHEELER_ROAD_PRACTICE"
  | "TWO_WHEELER_ROAD_PRACTICE"
  | "H_GROUND_PRACTICE"
  | "H_TEST_ASSISTANCE"
  | "TWO_WHEELER_GROUND_PRACTICE"
  | "DRIVING_TEST_ASSISTANCE"
  | "STUDENT_TRAINING_SESSION"
  | "OTHER_DUTY";

export type DutyTaskStatusValue =
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type HGroundQueueStatusValue =
  | "EXPECTED"
  | "ARRIVED"
  | "WAITING"
  | "PRACTISING"
  | "COMPLETED"
  | "ABSENT";

export type ScheduleTabKey =
  | "today"
  | "upcoming_test"
  | "h_queue"
  | "completed";

export const ACTIVITY_TYPE_META: Record<
  InstructorActivityTypeValue,
  {
    label: string;
    shortLabel: string;
    iconKey:
      | "car"
      | "bike"
      | "ground"
      | "test_h"
      | "two_ground"
      | "test_drive"
      | "training"
      | "duty";
  }
> = {
  FOUR_WHEELER_ROAD_PRACTICE: {
    label: "Four-Wheeler Road Practice",
    shortLabel: "4W Road",
    iconKey: "car",
  },
  TWO_WHEELER_ROAD_PRACTICE: {
    label: "Two-Wheeler Road Practice",
    shortLabel: "2W Road",
    iconKey: "bike",
  },
  H_GROUND_PRACTICE: {
    label: "H Ground Practice",
    shortLabel: "H Ground",
    iconKey: "ground",
  },
  H_TEST_ASSISTANCE: {
    label: "H-Test Assistance",
    shortLabel: "H-Test",
    iconKey: "test_h",
  },
  TWO_WHEELER_GROUND_PRACTICE: {
    label: "Two-Wheeler Ground Practice",
    shortLabel: "2W Ground",
    iconKey: "two_ground",
  },
  DRIVING_TEST_ASSISTANCE: {
    label: "Driving Test Assistance",
    shortLabel: "Driving Test",
    iconKey: "test_drive",
  },
  STUDENT_TRAINING_SESSION: {
    label: "Student Training Session",
    shortLabel: "Training",
    iconKey: "training",
  },
  OTHER_DUTY: {
    label: "Other Assigned Duty",
    shortLabel: "Duty",
    iconKey: "duty",
  },
};

export const ACTIVITY_TYPE_OPTIONS: Array<{
  value: InstructorActivityTypeValue;
  label: string;
}> = Object.entries(ACTIVITY_TYPE_META).map(([value, meta]) => ({
  value: value as InstructorActivityTypeValue,
  label: meta.label,
}));

export const DUTY_TASK_STATUS_OPTIONS: Array<{
  value: DutyTaskStatusValue;
  label: string;
}> = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const H_QUEUE_STATUS_OPTIONS: Array<{
  value: HGroundQueueStatusValue;
  label: string;
}> = [
  { value: "EXPECTED", label: "Expected" },
  { value: "ARRIVED", label: "Arrived" },
  { value: "WAITING", label: "Waiting" },
  { value: "PRACTISING", label: "Practising" },
  { value: "COMPLETED", label: "Completed" },
  { value: "ABSENT", label: "Absent" },
];

export function mapBookingToDutyTaskStatus(
  status: string,
  dailyStatus?: string | null
): DutyTaskStatusValue {
  if (status === "CANCELLED" || dailyStatus === "POSTPONED") {
    return "CANCELLED";
  }
  if (status === "COMPLETED" || dailyStatus === "COMPLETED") {
    return "COMPLETED";
  }
  if (dailyStatus === "PRACTISING" || dailyStatus === "CALLED") {
    return "IN_PROGRESS";
  }
  return "SCHEDULED";
}

export function mapBookingToActivityType(
  sessionType: string,
  courseVehicleCategory?: string | null
): InstructorActivityTypeValue {
  switch (sessionType) {
    case "H_PRACTICE":
      return courseVehicleCategory === "TWO_WHEELER"
        ? "TWO_WHEELER_GROUND_PRACTICE"
        : "H_GROUND_PRACTICE";
    case "ROAD_PRACTICE":
      return courseVehicleCategory === "TWO_WHEELER"
        ? "TWO_WHEELER_ROAD_PRACTICE"
        : "FOUR_WHEELER_ROAD_PRACTICE";
    case "MOCK_TEST":
      return "DRIVING_TEST_ASSISTANCE";
    case "BASICS":
    default:
      return "STUDENT_TRAINING_SESSION";
  }
}

export function resolveBookingHQueueStatus(booking: {
  hQueueStatus?: string | null;
  status: string;
  dailyStatus?: string | null;
}): HGroundQueueStatusValue {
  if (
    booking.hQueueStatus === "EXPECTED" ||
    booking.hQueueStatus === "ARRIVED" ||
    booking.hQueueStatus === "WAITING" ||
    booking.hQueueStatus === "PRACTISING" ||
    booking.hQueueStatus === "COMPLETED" ||
    booking.hQueueStatus === "ABSENT"
  ) {
    return booking.hQueueStatus;
  }
  if (booking.status === "COMPLETED" || booking.dailyStatus === "COMPLETED") {
    return "COMPLETED";
  }
  if (booking.dailyStatus === "PRACTISING") {
    return "PRACTISING";
  }
  if (booking.status === "WAITING" || booking.dailyStatus === "WAITING") {
    return "WAITING";
  }
  if (booking.dailyStatus === "POSTPONED") {
    return "ABSENT";
  }
  return "EXPECTED";
}

export interface ScheduleStudentSummary {
  id: string;
  studentCode: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  canOpenProfile: boolean;
}

export interface TodayDutyItem {
  id: string;
  source: "DUTY" | "BOOKING";
  code: string;
  activityType: InstructorActivityTypeValue;
  activityName: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: DutyTaskStatusValue;
  location: string | null;
  notes: string | null;
  completedAt: string | null;
  vehicle: {
    id: string;
    registrationNumber: string;
    makeModel: string;
  } | null;
  students: ScheduleStudentSummary[];
  guestName: string | null;
  studentCount: number;
}

export interface UpcomingTestItem {
  id: string;
  source: "OFFICIAL_RECORD" | "DUTY";
  studentId: string;
  studentCode: string;
  fullName: string;
  avatarUrl: string | null;
  phone?: string | null;
  status?: string;
  approvedAt?: string | null;
  testDate: string;
  startTime: string | null;
  endTime: string | null;
  testType: string;
  testLocation: string | null;
  vehicleCategories: StudentVehiclePillCategory[];
  daysRemaining: number;
  preparationStatus: string | null;
  profileCard: StudentProfileCardData;
}

export interface HQueueEntryItem {
  id: string;
  source: "BOOKING" | "DUTY_STUDENT";
  code: string;
  queueNumber: number | null;
  studentId: string;
  studentCode: string;
  fullName: string;
  avatarUrl: string | null;
  phone: string;
  scheduledArrivalTime: string | null;
  actualArrivalAt: string | null;
  category: "H_PRACTICE" | "H_TEST";
  status: HGroundQueueStatusValue;
  location: string | null;
  notes: string | null;
  profileCard: StudentProfileCardData;
}

export interface InstructorSchedulePayload {
  todayDateKey: string;
  todayItems: TodayDutyItem[];
  upcomingTests: UpcomingTestItem[];
  hQueueToday: HQueueEntryItem[];
  hQueueExpected: HQueueEntryItem[];
  hQueueAbsent: HQueueEntryItem[];
  completedToday: TodayDutyItem[];
  counts: {
    today: number;
    upcomingTests: number;
    hQueue: number;
    hQueueActive: number;
    hQueueExpected: number;
    hQueueAbsent: number;
    completed: number;
  };
}
